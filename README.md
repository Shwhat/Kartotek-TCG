<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/vault/apps/web/public/kartotek/logo-lockup-light.svg">
    <img src="apps/vault/apps/web/public/kartotek/logo-lockup.svg" alt="Kartotek Card Library" width="420">
  </picture>
</p>

# Kartotek TCG

Kartotek TCG is a self-hosted app for cataloguing a Magic: The Gathering collection and designing the labels, dividers and drawers that organize it. It runs as one Docker container and keeps your data on your own computer or server.

[Install](#install) · [Update](#update) · [Settings](#settings) · [Backups](#data-and-backups) · [Documentation](#documentation)

> **Development build.** Kartotek is still being tested and has no stable release yet. Try it with test data first, and keep your own backups.

## What it does

**Vault** looks after the cards.

- **Search** a local copy of the Scryfall card catalog with filters, Scryfall-style syntax, prices and price history.
- **Collections and set completion** track each printing you own, with finish, condition, language, value and missing cards. Import and export Moxfield, ManaBox, Archidekt, Deckbox and TCGplayer files.
- **Physical Library and storage** file your cards like a library catalog and record where the copies are. Each classified card gets a call number made of its class, name, set and collector number, such as `530 LIG M10 146`, and the Library sorts in that order.
- **Decks** have format checks, statistics, playtesting and links to the copies you own.
- **Trades, wishlists and purchases** keep offers, wants, spending and sealed products together.
- **Scanning, proxies and Wiki notes** add cards by camera, print proxy sheets, and hold your primers and guides.

**Forge** designs the storage.

- Make labels, dividers and drawer systems with a 2D layout and a 3D preview.
- Export 3MF, STL, OBJ and AMF for 3D printing, SVG and DXF for cutting, and engineering drawings.
- Start a label from a card or storage location in Vault.

Both parts share the same title bar, menus, tabs, account and theme. While a Forge project is open, the File, Edit, View and Help menus hold its commands.

## Install

You need [Docker](https://docs.docker.com/get-started/get-docker/) with the Compose plugin. Docker Desktop includes it; on Windows, use Linux container mode. The ready-made image supports AMD64 and ARM64, so you do not need the source code or any build tools.

### 1. Download the Compose file

Make a folder for Kartotek, open a terminal in it, and download [compose.yaml](compose.yaml).

**macOS or Linux**

```sh
curl -fLO https://raw.githubusercontent.com/Shwhat/Kartotek-TCG/main/compose.yaml
```

**Windows PowerShell**

```powershell
curl.exe -fLO https://raw.githubusercontent.com/Shwhat/Kartotek-TCG/main/compose.yaml
```

### 2. Start Kartotek

```sh
docker compose up -d --wait
```

The first start downloads about 500 MB. When it finishes, open [http://127.0.0.1:4313/login](http://127.0.0.1:4313/login) on the same computer.

### 3. Create the administrator account

A new installation makes a private setup code. The first account created with it becomes the administrator.

1. Get the code.

   **macOS or Linux**

   ```sh
   docker compose exec -T kartotek cat /data/first-admin-code
   ```

   **Windows PowerShell** (copies it to the clipboard)

   ```powershell
   docker compose exec -T kartotek cat /data/first-admin-code | Set-Clipboard
   ```

2. On the sign-in page, choose **Create account**.
3. Enter a username and password, and paste the code into **Invite code**.
4. Choose **Create account** and follow the setup wizard. It offers to download the card catalog, which search, imports and decks need. You can skip it and run it later from **Administration**.

Keep the code private. It only works while the installation has no accounts.

### Invite other people

Open **Administration → Sign-up**, select **Invite codes**, then choose **New invite code…** and **Create**. Share the code privately. They enter it under **Create account**. With the default settings, Kartotek can only be opened on the computer it runs on; see [Settings](#settings) to change that.

## Update

Create a whole-server backup in **Administration** and download a copy first. Then run this in the folder with `compose.yaml`:

```sh
docker compose pull
docker compose up -d --wait
```

The `latest` image is rebuilt after changes to the `main` branch pass the automated checks. Every update has its own version number, shown at the top of the guide under **Help**. To stay on one version, set `KARTOTEK_TAG` to its number, such as `0.65.3`, from the [package page](https://github.com/Shwhat/Kartotek-TCG/pkgs/container/kartotek-tcg). An older image may not open data that a newer one has changed, so restore a matching backup when you go back.

## Settings

Put any of these in a file named `.env` beside `compose.yaml`, then run `docker compose up -d --wait` again.

| Setting | Default | What it does |
| --- | --- | --- |
| `KARTOTEK_LOCAL_PORT` | `4313` | Port to open in the browser |
| `KARTOTEK_BIND` | `127.0.0.1` | Address to listen on. `0.0.0.0` lets other devices on your network connect |
| `KARTOTEK_TAG` | `latest` | Image version to run |
| `KARTOTEK_TRUSTED_PROXIES` | none | Exact IP addresses of your HTTPS reverse proxy, separated by commas |

Opening Kartotek to other devices without HTTPS sends passwords unencrypted, and a phone's browser will not allow the live camera scanner. Use an HTTPS reverse proxy for anything beyond a network you trust. See the [deployment guide](deploy/local/README.md#use-it-from-other-devices).

## Data and backups

Accounts, collections and designs are kept in the Docker volume `kartotek_library`. Stopping, updating or replacing the container keeps them. **Deleting the volume, including with `docker compose down --volumes`, deletes your data.**

| Task | Command |
| --- | --- |
| Check that it is healthy | `docker compose ps` |
| Read the logs | `docker compose logs --tail 50` |
| Stop | `docker compose stop` |
| Start again | `docker compose up -d --wait` |

The [deployment and recovery guide](deploy/local/README.md) covers restoring a backup and undoing a restore.

## Build from source

To run your own changes, clone the repository and use the local Compose file.

```sh
git clone https://github.com/Shwhat/Kartotek-TCG.git
cd Kartotek-TCG
docker compose -f compose.local.yaml up -d --build --wait
```

Add `-f compose.local.yaml` to the other commands on this page too. Both Compose files use the same volume and port, so run one at a time. Switching between them keeps your data, but back up first.

A local build shows `0.65.0` style numbers. To give it the counted version, set `KARTOTEK_VERSION` to the output of `python3 scripts/app-version.py` before building.

Run the repository and build-preparation checks with Python 3:

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
```

## Documentation

The full user guide is in the app under **Help**.

- [Deployment and recovery](deploy/local/README.md)
- [How the Docker image is published](docs/docker-distribution.md)
- [Verification and known limitations](docs/VERIFICATION.md)
- [Android debug build](docs/android-build.md) (for testing; there is no stable Android release)
- [Development reference](docs/DEVELOPMENT.md) and [contributor guidance](AGENTS.md)
- Source: [Vault](apps/vault/), [Forge](apps/forge/), [card providers](packages/card-providers/) and [shared contracts](packages/shared-contracts/)

## License and credits

No project-wide open-source license has been selected. Review [third-party licenses and asset rights](docs/LICENSES.md) and provider terms before redistribution.

Kartotek TCG is an independent fan application and is not affiliated with Wizards of the Coast. Magic: The Gathering and its card artwork belong to their respective rights holders. Card data comes from [Scryfall](https://scryfall.com/).
