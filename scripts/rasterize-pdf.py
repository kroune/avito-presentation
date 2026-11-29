import sys, pathlib
import pypdfium2 as pdfium

src, out = sys.argv[1], pathlib.Path(sys.argv[2])
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
out.mkdir(parents=True, exist_ok=True)
pdf = pdfium.PdfDocument(src)
for i, page in enumerate(pdf):
    w, h = page.get_size()
    page.render(scale=scale).to_pil().save(out / f"{i:02d}.png")
    print(i, w, h)
