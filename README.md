# Kartotek TCG

A planned unified trading-card collection management and physical storage design application, bringing together Vault and Forge.

**Status: repository foundation only.** No application code has been imported; no installable product, version or release is available. Vault and Forge are provisional workspace labels.

| Area | Purpose |
| --- | --- |
| [Vault](apps/vault/README.md) | Existing collection, deck and physical library functionality (planned import) |
| [Forge](apps/forge/README.md) | Existing label, divider, drawer and manufacturing functionality (planned import) |
| [Shared UI](packages/shared-ui/README.md) | Shared navigation and components after architecture approval |
| [Card providers](packages/card-providers/README.md) | Franchise/provider adapters after contract approval |
| [Shared contracts](packages/shared-contracts/README.md) | Versioned integration contracts after approval |
| [Assets](assets/README.md) | Reviewed branding and other assets |
| [Deployment](deploy/README.md) | Future self-contained deployment; not yet implemented |
| [Development](docs/DEVELOPMENT.md) | Current foundation commands and technical boundaries |

Existing sources: [mana-vault](https://github.com/Shwhat/mana-vault) and [TopLabel](https://github.com/Shwhat/TopLabel). They remain independently maintained and deployable. [Source provenance](docs/source-baseline.json) records the inspected revisions, not an automatic import instruction. No source code, production data, credentials, private specifications, or unreviewed assets are included in this repository.

## Development

See [AGENTS.md](AGENTS.md) for the central guidance entry point. Authorized contributors can access the private Agents consolidation specification through that entry point. The central spec is not mirrored here. Independently assigned development, including website source, follows the central task contract and nonpublishing CI; consolidation gates remain applicable to consolidation work.

Run the foundation checks with Python 3 (developer tooling only):

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
```

The Foundation CI workflow validates repository structure and nonpublishing CI. It does not build Vault or Forge, upload packages, deploy Pages or publish releases. [Source baseline verification](docs/SOURCE-BASELINE.md) separately checks exact public source revisions in disposable runners before import; no application source is committed. Application-specific tests will be added when implementations are imported and verified.

## Licensing

No new project license is selected in this foundation. Verify source and asset rights, attribution and provider terms before importing or distributing implementation material. Repository visibility alone does not grant permission to redistribute third-party assets.
