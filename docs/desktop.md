# Desktop packages

shift.gg installs like any other app. It opens on the fictional example, needs no Python, Node.js or browser and makes no internet requests.

| System | Package | How to open |
| --- | --- | --- |
| Windows 10 or later, x64 | `shift.gg-1.0.0-win-x64.exe` | Run the installer. It needs no administrator account. The ZIP runs without installing. |
| macOS 13 or later, Apple silicon | `shift.gg-1.0.0-mac-arm64.dmg` | Open it and drag shift.gg to Applications |
| macOS 13 or later, Intel | `shift.gg-1.0.0-mac-x64.dmg` | Same |
| Ubuntu or Debian, x64 | `shift.gg-1.0.0-linux-amd64.deb` | `sudo apt install ./shift.gg-1.0.0-linux-amd64.deb` |
| Other Linux, x64 | `shift.gg-1.0.0-linux-x86_64.AppImage` | Make it executable and run it. Some systems need FUSE 2. |

## The first time you open it

The packages have no publisher signature, so Windows and macOS warn about them. Continue only if the file came from the team.

- **Windows** may show **Windows protected your PC**. Choose **More info**, then **Run anyway**. If [Smart App Control](https://support.microsoft.com/windows/smart-app-control-faq-285ea03d-fa88-4d56-882e-6698afdb7003) is on, Windows can block the app with no way to allow just this one. School and company computers can block it too. Use another computer or the source build.
- **macOS** says Apple could not verify the app. Choose **Done**. Open **System Settings → Privacy & Security**, scroll down, choose **Open Anyway** and confirm. [Apple's steps](https://support.apple.com/en-au/102445) apply. This happens once.
- **Linux** shows no warning.

## Open match data

Only registered team members with their own copy of the organizer's data can use this. Judges and other coaches use the fictional example. The packages contain no match data.

Choose **File → Open match data…** and select the folder that contains `val` and `meta`. Pick the matches as usual. **File → Fictional example** goes back. The app asks before it discards marks or a note, and it forgets the folder when it closes.

This access ends on February 3, 2027 at 23:00 UTC, the cutoff in [period.py](../scout/period.py). After that the app explains that match data is closed. The fictional example keeps working.

While match data is open, a local service answers on `127.0.0.1`. Other programs on the same computer can reach it. It stops when you return to the example or close the window.

## Build the packages

Each system builds its own packages. Use Python 3.12 and Node.js 24 from a clean source checkout.

```sh
python -m pip install -r requirements-desktop.txt -r requirements-dev.txt
npm --prefix web ci
npm --prefix web run build
npm --prefix desktop ci
python -m tools.desktop
```

The packages appear in `build/desktop/packages`, outside Git. Pass the path of an installed or unpacked executable to `python -m tools.desktop_smoke` to check it. The check opens all four views, tries a wrong folder, imports generated matches and returns to the example. On Linux without a display, put `xvfb-run -a` in front.

The **Desktop packages** workflow does the same on Windows, both Mac types and Linux when the packaging changes. Run it by hand for any other release candidate, because ordinary page edits do not start it. Its downloads last 14 days and need a GitHub sign-in. Judges use the assets of a release. It publishes nothing.

## Before a release

1. Run the workflow on the exact commit and check that all four jobs passed.
2. Open each package on a real computer. Automated checks do not cover security warnings or printing to paper.
3. Decide on signing. Windows needs a code signing certificate. macOS needs an Apple Developer account for [signing and notarization](https://developer.apple.com/developer-id/).
4. Finish [the release review](../VERIFICATION.md#before-public-release) and get approval before sharing a download.
