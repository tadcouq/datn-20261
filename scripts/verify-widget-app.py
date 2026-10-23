"""Verify packaged widget resources AND signed App Group entitlements on macOS.

Usage: python3 scripts/verify-widget-app.py /path/to/StudySnap.app
A successful Xcode build alone does not prove that App Groups work at runtime.
"""
import plistlib
import subprocess
import struct
import sys
from pathlib import Path


def simulator_entitlements(executable: Path) -> dict:
    # Xcode embeds Simulator entitlements in Mach-O rather than the signing blob.
    data = executable.read_bytes()
    if data[:4] != b'\xcf\xfa\xed\xfe':
        raise ValueError('Expected a thin 64-bit Simulator executable')
    commands = struct.unpack_from('<I', data, 16)[0]
    position = 32
    for _ in range(commands):
        command, size = struct.unpack_from('<II', data, position)
        if command == 0x19:  # LC_SEGMENT_64
            sections = struct.unpack_from('<I', data, position + 64)[0]
            for index in range(sections):
                section = position + 72 + index * 80
                name = data[section:section + 16].rstrip(b'\0')
                if name == b'__entitlements':
                    length = struct.unpack_from('<Q', data, section + 40)[0]
                    offset = struct.unpack_from('<I', data, section + 48)[0]
                    return plistlib.loads(data[offset:offset + length].rstrip(b'\0'))
        position += size
    return {}


def verify(app: Path) -> None:
    group = 'group.app.studysnap.mobile'
    targets = [(app, 'app.studysnap.mobile'),
               (app / 'PlugIns/ExpoWidgetsTarget.appex', 'app.studysnap.mobile.widgets')]
    for target, identifier in targets:
        info = plistlib.loads((target / 'Info.plist').read_bytes())
        if info.get('CFBundleIdentifier') != identifier:
            raise ValueError(f'{target.name}: unexpected bundle identifier')
        if info.get('ExpoWidgetsAppGroupIdentifier') != group:
            raise ValueError(f'{target.name}: incorrect App Group configuration')
        subprocess.run(['codesign', '--verify', '--strict', str(target)], check=True, capture_output=True)
        result = subprocess.run(['codesign', '-d', '--entitlements', ':-', str(target)],
                                check=True, capture_output=True)
        if not result.stdout.strip():
            raise ValueError(f'{target.name}: no signed entitlements; do not disable signing for Simulator')
        entitlements = plistlib.loads(result.stdout)
        if group not in entitlements.get('com.apple.security.application-groups', []):
            entitlements = simulator_entitlements(target / info['CFBundleExecutable'])
        if group not in entitlements.get('com.apple.security.application-groups', []):
            raise ValueError(f'{target.name}: missing embedded App Group entitlement')
        bundle = target / 'ExpoWidgets.bundle/ExpoWidgets.bundle'
        if not bundle.is_file() or bundle.stat().st_size == 0:
            raise ValueError(f'{target.name}: widget JS bundle missing or empty')
        print(f'OK: {identifier}, verified signature, embedded App Group and widget bundle')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('Usage: python3 scripts/verify-widget-app.py /path/to/StudySnap.app')
    try:
        verify(Path(sys.argv[1]))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f'Widget packaging check failed: {error}')
