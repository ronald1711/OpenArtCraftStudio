#!/usr/bin/env python3
"""Package an already-built custom-protocol binary as a separate macOS app."""
import pathlib
import plistlib
import shutil
import subprocess
import sys

repo = pathlib.Path(__file__).resolve().parents[1]
output = pathlib.Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else repo / 'dist/OpenArtCraftStudio.app'
if output.exists():
    raise SystemExit(f'Refusing to overwrite {output}; move the old custom build first.')
contents = output / 'Contents'
(contents / 'MacOS').mkdir(parents=True)
(contents / 'Resources').mkdir()
shutil.copy2(repo / 'target/debug/artcraft', contents / 'MacOS/OpenArtCraftStudio')
shutil.copy2(repo / 'crates/desktop/artcraft/icons/icon.icns', contents / 'Resources/icon.icns')
info = {
    'CFBundleName': 'OpenArtCraftStudio',
    'CFBundleDisplayName': 'OpenArtCraftStudio',
    'CFBundleExecutable': 'OpenArtCraftStudio',
    'CFBundleIdentifier': 'net.openartcraftstudio.desktop',
    'CFBundleVersion': '0.42.1',
    'CFBundleShortVersionString': '0.42.1',
    'CFBundlePackageType': 'APPL',
    'CFBundleIconFile': 'icon.icns',
    'NSHighResolutionCapable': True,
    'LSMinimumSystemVersion': '12.0',
    'NSLocalNetworkUsageDescription': 'Connect to your configured image generation gateway.',
}
(contents / 'Info.plist').write_bytes(plistlib.dumps(info))
subprocess.run(['codesign', '--force', '--deep', '--sign', '-', str(output)], check=True)
print(output)
