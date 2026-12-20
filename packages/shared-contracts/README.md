# Shared contracts

This private TypeScript package defines common data types and parsers used by Vault, Forge and the card-provider package. It covers identities, errors, designs, assets, preferences, storage snapshots and moves. It has no runtime dependencies and does not provide a server or storage.

The contracts validate wire shapes and limits, not the whole operation. Callers must enforce authentication, authorization, transactions and idempotency; validate actual geometry and asset bytes; and apply request-body limits before parsing. A storage snapshot is not inventory authority: the server must recheck grants, revisions and stock when confirming a move. Provider references retain their namespace.

From this directory, run `npm test` with Node 24. CI also type-checks and builds the package using the retained Vault compiler. The application build compiles it before its consumers. Contract tests alone do not verify the hosted application.
