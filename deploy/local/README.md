# Local Phase 7 Docker preview

Kartotek TCG  runs in a Linux container on Docker Desktop. Vault and Forge share one Fastify origin. Keep the preview on loopback and use synthetic data only.

## First launch

From the repository root with Docker Desktop in Linux container mode, run the following in PowerShell. Docker supplies Node and the build tools. The initial build needs network access.

```powershell
docker compose -f compose.local.yaml config -q
docker compose -f compose.local.yaml build
docker compose -f compose.local.yaml up -d --wait
docker compose -f compose.local.yaml ps
```

Visit [the local sign-in page](http://127.0.0.1:4313/login) and select **Create account**. The first account becomes the administrator. Copy the generated code without displaying it in the terminal.

```powershell
docker compose -f compose.local.yaml exec -T kartotek cat /data/first-admin-code | Set-Clipboard
```

Paste it into **Invite code**, choose your username and password, then create the account. Keep the code private. It is generated once inside the dedicated volume, never baked into the image. After the first signup the server requires normal invitations. The initial code cannot invite additional users. The setup wizard allows you to skip or request the card catalog download. Open **Forge projects** from Home to try the editor. Hosted project saves and saved labels are distinct.

## Storage workflow

Use **Library > Storage & labels** to create a location and select an owned printing. Review the source, destination, and quantity before confirming. No print is necessary. **Create label in Forge** passes a short-lived selection to the editor. Choose **Suggest text**, edit the result and add a row. Save the design before exporting a revision. With existing projects use **Collection labels** directly in the editor. None of those design actions move stock.

## Operations and recovery

- Stop with `docker compose -f compose.local.yaml stop`. Start again with `docker compose -f compose.local.yaml up -d --wait`. The restart policy is unless-stopped.
- The only listener published by the project is 127.0.0.1 port 4313. Set KARTOTEK_LOCAL_PORT before launch to select another free port. The health check calls /api/health on the internal port 3000.
- The named Docker volume kartotek-phase7_library persists the SQLite database, private Forge blobs, setup code, pictures and server backups at /data. The application runs as the non-root node user. Never delete the volume to update the application.
- Before rebuilding, create a whole-server backup under Administration and download a copy to private storage outside Docker. The database snapshot includes active Forge SVGs. For a full volume copy including picture caches, stop the service first and use Docker Desktop volume export. Protect exports like account credentials.
- To restore a current-format server backup, use Administration on a disposable instance first. Check projects and symbols, then use the restore workflow on the intended instance only. Restart the service if needed to apply the pending restore. Never copy an active SQLite database alone.
- Update by repeating the build and up commands after a backup. Check `docker compose -f compose.local.yaml logs --tail 50` and `docker compose -f compose.local.yaml ps` for startup issues. If the port changes, use the new URL.
- This preview uses the retained Vault dependency candidate and the Phase 6 isolated editor build. Standard admin-configured catalog updates can contact external providers. No optional Playmat service, Android distribution, public deployment or image publication is configured.

## Recover a failed restore

On startup the server checks the pending file again. If validation fails, preserve the volume and inspect the logs. With the service stopped, quarantine a damaged pending file before reopening the current database. The following command refuses to overwrite an earlier quarantine.

```powershell
docker compose -f compose.local.yaml stop
docker compose -f compose.local.yaml run --rm --no-deps --entrypoint sh kartotek -ec 'cd /data && test ! -e rejected.restore && mv kartotek.sqlite.restore rejected.restore'
docker compose -f compose.local.yaml up -d --wait
```

For rollback after a successful restore, list the snapshots with `docker compose -f compose.local.yaml exec -T kartotek ls -t /data`. Copy the intended `kartotek.sqlite.before-restore-*` file to a private directory with Compose cp, using the exact filename. Upload it as a server backup on a fresh test instance first. A restore replaces all accounts, sessions and records with the snapshot state. Restrict access throughout recovery. These rollback files are separate from scheduled backup retention. Check disk space and retain a verified external copy before pruning manually.

[Phase 7 verification](../../docs/PHASE-7.md)
