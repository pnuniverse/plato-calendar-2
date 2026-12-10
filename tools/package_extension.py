import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parents[1]
NOTICE = "assets/noti.html"


def check_notice(version):
    html = (ROOT / NOTICE).read_text(encoding="utf-8")
    header = re.search(r">\s*Ver\s+([\d.]+)\s*<", html)
    latest = re.search(r">\s*Ver\s+([\d.]+):\s*<", html)
    if not header or header[1] != version or not latest or latest[1] != version:
        raise SystemExit(f"{NOTICE}의 상단 버전과 변경 이력 첫 항목을 {version}에 맞춰 주세요.")


def package():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    check_notice(version)
    output = ROOT / "release"
    output.mkdir(exist_ok=True)
    destination = output / f"plato-calendar-{version}.zip"

    with TemporaryDirectory(dir=output) as temp:
        build = Path(temp) / "build"
        subprocess.run(["npm", "run", "build", "--", "--output-path", str(build)],
                       cwd=ROOT, check=True)

        # 공지 페이지는 manifest 대신 서비스 워커가 직접 연다.
        resources = {"manifest.json", NOTICE, manifest["background"]["service_worker"]}
        resources.update(manifest["icons"].values())
        files = {}
        for script in manifest["content_scripts"]:
            resources.update(script.get("css", []))
            for name in script["js"]:
                files[name] = build / name
        for group in manifest["web_accessible_resources"]:
            resources.update(group["resources"])
        for pattern in sorted(resources):
            matches = [path for path in ROOT.glob(pattern) if path.is_file()]
            if not matches:
                raise SystemExit(f"배포 파일을 찾을 수 없습니다: {pattern}")
            for path in matches:
                files[path.relative_to(ROOT).as_posix()] = path

        archive = Path(temp) / destination.name
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as zip_file:
            for name, path in sorted(files.items()):
                zip_file.write(path, name)
        archive.replace(destination)
    print(f"배포 ZIP 생성 완료: {destination.relative_to(ROOT)}")


if __name__ == "__main__":
    package()
