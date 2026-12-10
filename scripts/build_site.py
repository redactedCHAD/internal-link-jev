"""Build an explicit public bundle containing the splash and saved dashboards."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
out = root / 'publish'
out.mkdir(exist_ok=True)
shutil.copy2(root/'index.html', out/'index.html')
for folder in ('site', 'thanks', 'privacy'):
    if (root/folder).exists():
        shutil.copytree(root/folder, out/folder, dirs_exist_ok=True)
for name in ('distropixel', 'ace-north-metro-denver', 'ace-north-metro-denver-v2'):
    # Publish only the review deliverables, never caches or raw crawl data.
    shutil.copytree(root/'examples'/name/'out', out/'examples'/name/'out', dirs_exist_ok=True)
print(f'Public bundle: {out}')
