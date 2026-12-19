"""Write vertical.html from index.html: same scenes and timeline, 1080x1920 layout (vertical.css, window.VERT)."""
import pathlib
d = pathlib.Path(__file__).parent
s = (d / "index.html").read_text(encoding="utf-8")
s = s.replace("shares the<br>embedding", "shares the embedding")
s = s.replace("</style>", "</style>\n<link rel=\"stylesheet\" href=\"vertical.css\">", 1)
s = s.replace('<script src="../engine.js"></script>', '<script>window.VERT = true;</script>\n<script src="../engine.js"></script>', 1)
s = s.replace("<body>", '<body>\n<img id="brand" src="../../brand/meiteilon-logo.svg" alt="MeiteiLon AI">', 1)
(d / "vertical.html").write_text(s, encoding="utf-8")
print("wrote vertical.html")
