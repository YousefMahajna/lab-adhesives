# Lab Adhesives

Live: https://yousefmahajna.github.io/lab-adhesives/

## Single lab password (30 November 2026)

Editors select their name and enter `lab` once. The same submission establishes a shared, inventory-only Firebase password session. No NVIDIA email, personal account registration, verification email, or second password is requested from editors. Hub editors also enter `lab` once; their selected name and draft namespace are retained. Viewer entry does not restore or unlock the shared editor session.

One-time owner activation: publish the updated `firebase-database-rules.json` in Firebase Console, open Shared setup in your existing owner browser, tick the rules confirmation and click **Activate lab login**. Do not reinitialize the inventory. Activation creates/signs into one technical Firebase account and approves its UID in `adhesiveLabLoginV1`; it never writes the inventory or Gist. The existing owner sign-in is retained only for setup and permission administration. Without the updated rules and activation, ordinary editors receive an explicit setup message and cannot save.

The shared login uses a separate named Firebase app and session persistence, leaving owner/other lab-app sessions separate. The backend credential is a domain-separated SHA-256 encoding of the entered password to meet Firebase credential length requirements. Encoding does not strengthen the short shared password. Anyone knowing `lab` shares the same inventory editor authority; selected names are labels, not verified identities. The approved shared UID can edit existing inventory only: it cannot initialize storage, alter access grants or modify other apps. Set `adhesiveLabLoginV1/enabled` to false to revoke it. No GitHub/admin credentials are placed in the page.

## Shared autosave activation

Open [Shared setup](https://yousefmahajna.github.io/lab-adhesives/shared-setup.html). Publish `firebase-database-rules.json` in the Firebase Console, create and verify the owner's `ymahajna@nvidia.com` account, preview the Gist source, then initialize. Setup copies the latest complete inventory to an empty `adhesivesSharedV1` Firebase path using an ETag conditional write. It cannot replace existing inventory. The Gist archive and separate datasheet files are never modified by this version.

Deployment alone does not migrate data or enable writes. Until initialization, the page reads the saved Gist inventory and blocks editing with a Shared setup link. Reload open inventory tabs after initialization.

The supplied Firebase web configuration is a public client identifier, not an admin credential. No service-account keys or GitHub tokens are embedded. Authentication uses the official Firebase SDK. Inventory editors use the single shared lab password described above. Verified owner accounts remain available for setup and administration only.

## Entry and permissions

The regular URL retains the existing name selector. Hub links retain the selected-email handoff, skip the selector and load the shared hub policy. The single lab password establishes the shared Firebase editor session; server rules check its approved UID. The selected name/email remains the display identity and draft namespace. Existing verified account grants continue to authorize their original sessions.

The owner alone initializes and updates `adhesiveAccessV1`. The hub synchronizes that mirror after successful Users saves and reports any sync failure explicitly. Use Shared setup → Sync permissions to retry. Server rules consult the currently saved mirror on every write; revoking Editor prevents further stock writes even from an open tab. General NVIDIA default levels and individual No access entries are supported.

Editors using the lab password and existing verified editors/managers/owner can edit inventory, shipments and comments. Viewers remain read-only unless they separately use an existing verified Viewer session for comments. Comment authors on the shared login are labels rather than verified individual identities. Public read access is retained from the existing deployment. The supplied rules protect the new Adhesives paths and preserve existing public-write behavior at Activities `appState` and `processRecipeLibrary`; those applications have not yet migrated to verified authorization. Never grant `.write:true` at the database root, because ancestor grants bypass child restrictions.

The old exposed GitHub credential must remain revoked. Historical commits and backups can still contain it; deleting it from current source does not invalidate a token.

## Saves and recovery

Every edit attempts an automatic Firebase save. Saves read the latest shared data, merge only changed fields and conditionally write the read ETag. Conflicts re-read and retry at most three times. A confirmed server response clears the recovery record and shows Saved. A failed/unconfirmed write shows Not saved and retains the edit for retry; it does not report success. Datasheet uploads remain in page memory until confirmed, with a before-leaving warning.

Other visible tabs refresh about every ten seconds and on foregrounding. Both direct and hub URLs use the same shared source. Unknown row fields, zero quantities, hidden legacy Owner values, comments, shipments, extra main-file metadata and datasheet references survive migration and normal saves. New datasheets live in the Firebase inventory; existing attachment URLs continue to read the untouched Gist files.

Previous per-email unsaved records are retained. In the original browser, select the matching original name/email and enter the lab password to recover changed fields over the latest shared data and autosave them. Existing verified-session drafts keep their original identity namespace. Recovery records are used for connection failures, rather than as the ordinary inventory source. They are removed after confirmed saving. A downgrade to Viewer never replays an Editor's inventory draft.

## Stock and Excel

Min QTY is independently editable after QTY. Below Min QTY is red; Min QTY through below 130% is dark yellow; 130% or higher is normal. Missing values are unknown rather than zero. Red-first/yellow-first sorting and stock-color filters affect only displayed rows. Owner is hidden from the inventory form/table but retained in data and a hidden Excel Owner (legacy) column. Existing workbooks without Min QTY do not reset minima; attachments and unknown row fields survive imports.

`node scripts/weekly-low-stock.cjs` produces a read-only urgent report for Michael and Yousef. It reads Firebase once initialized and uses the Gist only when the new path is absent. A failed Firebase read never falls back to a potentially stale Gist. The separately configured Codex Sunday 09:00 Israel-time automation prepares an Outlook draft for below-minimum items only. The user manually sends it. Yellow warnings do not trigger urgent emails.

## Validation

Run `node --test tests/*.test.cjs` with Node 24. Tests cover source preservation, conflict detection, denied saves, Viewer comment restrictions and server authorization predicates, alongside existing entry, low-stock and merge tests. Rule-predicate tests are not a Firebase emulator; Firebase Console validates rule syntax when publishing. Workspace browser tests mock all writes and check both entry routes, cross-browser saves, failures/retry and recovery. The single-password tests additionally cover fresh-browser login, rejected passwords, disabled/mismatched grants, owner-only activation, scoped server authorization, and direct/hub browser flows. Browser writes use a mocked database; production activation and Firebase rule publication still require the owner.

