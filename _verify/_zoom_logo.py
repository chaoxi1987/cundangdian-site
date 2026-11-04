from PIL import Image

shot = Image.open(r'F:/AI/网站/_verify/shots/logo-1440.png')
crop = shot.crop((20, 20, 420, 100)).resize((1200, 240), Image.NEAREST)
crop.save(r'F:/AI/网站/_verify/shots/logo-zoom.png')
print(crop.size)
