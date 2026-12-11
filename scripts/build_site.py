"""Build an explicit public bundle containing the splash and saved dashboards."""
from pathlib import Path
import shutil
import argparse

root = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--include-app',action='store_true')
parser.add_argument('--private-trial',action='store_true',help='Open the hosted app at the trial site root')
options=parser.parse_args()
if options.private_trial and not options.include_app:
    raise SystemExit('--private-trial requires --include-app')
out = root / 'publish'
# This directory contains only generated public output. Refuse path drift.
if out.resolve().parent != root or out.resolve().name != 'publish' or out.is_symlink():
    raise SystemExit('Unsafe publish directory')
if out.exists():
    shutil.rmtree(out)
out.mkdir(exist_ok=True)
shutil.copy2(root/'index.html', out/'index.html')
for folder in ('site', 'thanks', 'privacy'):
    if (root/folder).exists():
        shutil.copytree(root/folder, out/folder, dirs_exist_ok=True)
for name in ('distropixel', 'ace-north-metro-denver', 'ace-north-metro-denver-v2'):
    # Publish only the review deliverables, never caches or raw crawl data.
    shutil.copytree(root/'examples'/name/'out', out/'examples'/name/'out', dirs_exist_ok=True)
print(f'Public bundle: {out}')

if options.include_app:
    if not (root/'app/dist/index.html').exists():
        raise SystemExit('Build the app first with npm run build:app')
    shutil.copytree(root/'app/dist',out/'app')
if options.private_trial:
    (out/'_redirects').write_text('/ /app/ 302!\n/app/* /app/index.html 200\n',encoding='utf-8')
