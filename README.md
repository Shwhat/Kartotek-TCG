# Kartotek TCG

Kartotek TCG is a self-hosted app for managing a Magic: The Gathering collection and designing the labels, dividers, and drawers that organize it. **Vault** manages cards, decks, notes, and storage locations. **Forge** lets you edit designs and export them for printing.

**Local installation** · Use test data and keep the installation on your computer. The included Docker Compose configuration binds to `127.0.0.1` and supports Linux containers on AMD64 and ARM64.

## Quick start

Install Docker with the Compose plugin, or use Docker Desktop in Linux container mode. The first build needs internet access. Docker provides the application runtime and build tools.

Clone the repository with Git, or download and extract the repository ZIP. If you already have the files, open a terminal in the folder containing `compose.local.yaml` and skip the clone step.

```sh
git clone https://github.com/Shwhat/Kartotek-TCG.git
cd Kartotek-TCG
```

Build and start the application from the repository root.

```sh
docker compose -f compose.local.yaml up -d --build --wait
```

Open [Kartotek TCG on this computer](http://127.0.0.1:4313/login). If you already have an account on this installation, sign in.

### Create the first administrator account

On a fresh installation, Kartotek generates a private setup code. You enter it in the **Invite code** field. The first account becomes the server administrator.

1. Get the setup code from the running container using one of the commands below.
2. On the [sign-in page](http://127.0.0.1:4313/login), choose **Create account**.
3. Enter a username and password, confirm the password, and paste the code into **Invite code**.
4. Choose **Create account** and follow the setup wizard. You can skip the card catalog download and run it later from **Administration**.

**Windows PowerShell** copies the code to your clipboard.

```powershell
docker compose -f compose.local.yaml exec -T kartotek cat /data/first-admin-code | Set-Clipboard
```

**macOS or Linux** users can run this in a private terminal, then copy the displayed code.

```sh
docker compose -f compose.local.yaml exec -T kartotek cat /data/first-admin-code
```

Keep the setup code private. It only works while the installation has no accounts.

### Invite another user

Sign in as an administrator and open **Administration → Sign-up**. Select **Invite codes**, then choose **New invite code…** and **Create**. Share the new code privately. The recipient uses it under **Create account** on the same installation. The default local address only works on the computer running Kartotek.

## Try a storage workflow

Open **Library → Storage & labels**. Create a location, choose a printing you own, and select **Create label in Forge**. Edit the label, save the design, and preview the export. To record a physical move, review the source, destination, and quantity and confirm the move separately. Saving or printing a label leaves inventory counts unchanged.

## Manage the installation

Run these commands from the repository root.

| Task | Command |
| --- | --- |
| Check service health | `docker compose -f compose.local.yaml ps` |
| Inspect startup logs | `docker compose -f compose.local.yaml logs --tail 50` |
| Stop the app | `docker compose -f compose.local.yaml stop` |
| Start it again | `docker compose -f compose.local.yaml up -d --wait` |

By default, the named Docker volume `kartotek_library` keeps your accounts, collection, and designs between restarts. **Deleting the volume deletes that data.** Before updating, create a whole-server backup in **Administration** and download a copy outside Docker. After updating the source files, repeat the build and start command above.

See the [deployment and recovery guide](deploy/local/README.md) for changing the port, exporting the volume, restoring a backup, and rolling back a restore.

## Registry-based development updates (planned)

[Docker continuous delivery](docs/docker-distribution.md) defines AMD64 and ARM64 GHCR publishing and Watchtower use once attribution review and main CI pass and the owner enables the channel. Until activation, use the local build above.

## Development

Explore [Vault](apps/vault/), [Forge](apps/forge/), [card providers](packages/card-providers/), and [shared contracts](packages/shared-contracts/). See [verification and limitations](docs/VERIFICATION.md) and [AGENTS.md](AGENTS.md) for contributor guidance.

For Android development testing, see the [debug APK build and download guide](docs/android-build.md). The expiring Actions test artifact is not a production release.

Run the repository and build-preparation checks with Python 3.

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
```

## Licensing

No project-wide open-source license has been selected. Review [third-party licenses and asset rights](docs/LICENSES.md) and provider terms before redistribution.
