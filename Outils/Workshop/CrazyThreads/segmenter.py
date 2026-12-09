# Crazy Threads : découpage des vêtements d'une photo par un modèle local (SegFormer B2 Clothes, GPU si présent).
# Aucun service externe. Lancé par serveur.js avec le Python de ComfyUI (torch + transformers déjà installés).
#
# Mode ouvrier (défaut) : une requête JSON par ligne sur stdin {"id":..,"base64":..}, une réponse JSON par ligne sur stdout.
# Mode essai : python segmenter.py photo.jpg  -> imprime la réponse (sans les découpes) et écrit les découpes à côté.
#
# Réponse : {"id", "ok", "methode": "segformer", "personne": part du cadre occupée par la personne,
#            "pieces": [{"etiquette", "slot", "zone": {x,y,w,h en %}, "rgb": [r,g,b], "part", "decoupe": PNG base64}]}
import base64, io, json, os, sys

MODELE = os.environ.get('CT_MODELE') or os.path.normpath(os.path.join(
    os.path.dirname(os.path.abspath(__file__)), '..', '..', 'ComfyUI', 'models_dl', 'segmentation', 'segformer_b2_clothes'))
COTE_MAX = 1536          # la photo est réduite à ce côté pour le calcul et les découpes
PART_MIN = 0.0015        # une étiquette sous 0,15 % de l'image est ignorée (taches)

# étiquettes du modèle -> emplacement de Crazy Threads ; les deux souliers sont fusionnés
ETIQ_SLOT = {1: ('chapeau', 'chapeau'), 4: ('haut', 'haut'), 5: ('jupe', 'bas'), 6: ('pantalon', 'bas'), 7: ('robe', 'robe'),
             8: ('ceinture', 'accessoire'), 9: ('souliers', 'souliers'), 10: ('souliers', 'souliers'),
             16: ('sac', 'accessoire'), 17: ('foulard', 'accessoire'), 3: ('lunettes', 'accessoire')}
PERSONNE = set(range(1, 18))

_modele = None


def charger():
    global _modele
    if _modele is None:
        import torch
        from transformers import SegformerImageProcessor, AutoModelForSemanticSegmentation
        dev = 'cuda' if torch.cuda.is_available() else 'cpu'
        proc = SegformerImageProcessor.from_pretrained(MODELE)
        mod = AutoModelForSemanticSegmentation.from_pretrained(MODELE).to(dev).eval()
        if dev == 'cuda':
            mod = mod.half()
        _modele = (torch, proc, mod, dev)
    return _modele


def segmenter(img):
    import numpy as np
    from PIL import Image
    from scipy import ndimage
    torch, proc, mod, dev = charger()
    img = img.convert('RGB')
    k = min(1.0, COTE_MAX / max(img.size))
    if k < 1:
        img = img.resize((round(img.width * k), round(img.height * k)), Image.LANCZOS)
    W, H = img.size
    x = proc(images=img, return_tensors='pt')['pixel_values'].to(dev)
    with torch.no_grad():
        lg = mod(pixel_values=x.half() if dev == 'cuda' else x).logits
        lg = torch.nn.functional.interpolate(lg.float(), size=(H, W), mode='bilinear', align_corners=False)
        pr = torch.softmax(lg, 1)[0]
        conf, carte = pr.max(0)
        conf = conf.cpu().numpy(); carte = carte.cpu().numpy().astype(np.uint8)
        del pr, lg
    rgb = np.asarray(img)
    personne = float(np.isin(carte, list(PERSONNE)).mean())
    groupes = {}
    for e, (nom, slot) in ETIQ_SLOT.items():
        m = carte == e
        if m.any():
            g = groupes.setdefault(nom, [slot, np.zeros_like(m)])
            g[1] |= m
    pieces = []
    for nom, (slot, m) in groupes.items():
        # nettoyage : on ferme les petits trous, puis on garde les composantes qui pèsent (>= 8 % de la plus grosse)
        m = ndimage.binary_closing(m, iterations=2)
        lab, n = ndimage.label(m)
        if n == 0:
            continue
        tailles = ndimage.sum(m, lab, range(1, n + 1))
        garde = [i + 1 for i, t in enumerate(tailles) if t >= max(tailles) * 0.08]
        m = np.isin(lab, garde)
        # solidité : part du masque dans sa plus grosse composante (1 = un seul morceau, bas = éparpillé)
        solide = float(max(tailles) / max(1.0, sum(tailles[i - 1] for i in garde)))
        part = float(m.mean())
        if part < PART_MIN:
            continue
        ys, xs = np.nonzero(m)
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        coul = np.median(rgb[m], axis=0).round().astype(int).tolist()
        # découpe : RGBA recadrée, bord adouci d'un pixel
        alpha = ndimage.gaussian_filter(m.astype(np.float32), 0.8)
        rgba = np.dstack([rgb, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])[y0:y1, x0:x1]
        tampon = io.BytesIO()
        Image.fromarray(rgba, 'RGBA').save(tampon, 'PNG', optimize=True)
        # confiance : probabilité moyenne du modèle sur les pixels de la pièce
        pieces.append({'etiquette': nom, 'slot': slot, 'part': round(part, 4), 'rgb': coul,
                       'confiance': round(float(conf[m].mean()), 3), 'solide': round(solide, 3),
                       'zone': {'x': round(x0 / W * 100, 2), 'y': round(y0 / H * 100, 2),
                                'w': round((x1 - x0) / W * 100, 2), 'h': round((y1 - y0) / H * 100, 2)},
                       'decoupe': base64.b64encode(tampon.getvalue()).decode('ascii')})
    # silhouette de la personne (toutes étiquettes sauf fond) : sert à poser chaque pièce sur le mannequin 3D là où elle était
    # sur la personne. « entier » = de la tête aux pieds (le haut vient de chapeau/cheveux/visage, le bas de souliers/jambes).
    sil = None
    pm = np.isin(carte, list(PERSONNE))
    if pm.any():
        ys, xs = np.nonzero(pm)
        haut_ok = bool(np.isin(carte[ys.min(), :], [1, 2, 11]).any())
        bas_ok = bool(np.isin(carte[ys.max(), :], [9, 10, 12, 13]).any())
        sil = {'x': round(xs.min() / W * 100, 2), 'y': round(ys.min() / H * 100, 2), 'w': round((xs.max() + 1 - xs.min()) / W * 100, 2),
               'h': round((ys.max() + 1 - ys.min()) / H * 100, 2), 'ratio': round(W / H, 4), 'entier': bool(haut_ok and bas_ok and ys.min() > 1 and ys.max() < H - 2)}
    ordre = ['chapeau', 'haut', 'robe', 'bas', 'souliers', 'accessoire']
    pieces.sort(key=lambda p: (ordre.index(p['slot']), p['zone']['y']))
    return {'ok': True, 'methode': 'segformer', 'personne': round(personne, 4), 'silhouette': sil, 'pieces': pieces}


def ouvrier():
    from PIL import Image
    for ligne in sys.stdin:
        if not ligne.strip():
            continue
        q = {}
        try:
            q = json.loads(ligne)
            r = segmenter(Image.open(io.BytesIO(base64.b64decode(q['base64'].split(',')[-1]))))
        except Exception as e:  # une photo illisible ne tue pas l'ouvrier
            r = {'ok': False, 'erreur': type(e).__name__ + ': ' + str(e)[:300]}
        r['id'] = q.get('id')
        sys.stdout.write(json.dumps(r) + '\n')
        sys.stdout.flush()


if __name__ == '__main__':
    if len(sys.argv) > 1:
        from PIL import Image
        import time
        t = time.time()
        r = segmenter(Image.open(sys.argv[1]))
        base = os.path.splitext(sys.argv[1])[0]
        for i, p in enumerate(r['pieces']):
            with open(base + '_%d_%s.png' % (i, p['etiquette']), 'wb') as f:
                f.write(base64.b64decode(p.pop('decoupe')))
        r['secondes'] = round(time.time() - t, 2)
        print(json.dumps(r, indent=1))
    else:
        if not os.path.isdir(MODELE):
            sys.stdout.write(json.dumps({'ok': False, 'erreur': 'modele absent : ' + MODELE}) + '\n')
            sys.exit(1)
        ouvrier()
