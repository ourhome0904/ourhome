# Apps Script bridge

This Apps Script project is the data bridge for the GitHub Pages PWA. It runs as the owner, verifies each OAuth access token through Google's UserInfo endpoint, and only processes accounts listed in `OURHOME_ALLOWED_EMAILS`.

## Update the project

1. Replace `Code.gs` with this folder's `Code.gs`. Add an HTML file named `Bridge`, or replace the contents of the existing `Bridge.html` file with this folder's `Bridge.html`.
2. Save, then run `setup()` once in the editor as the spreadsheet owner. Approve spreadsheet and outbound HTTPS access. If this project already initialized the ledger, its stored spreadsheet ID is reused.
3. In **Project Settings → Script properties**, set:
   - `OURHOME_APP_ORIGIN`: `https://ourhome0904.github.io` (no repository path).
   - `OURHOME_ALLOWED_EMAILS`: the comma-separated list in the local `private-users.local` file. Keep that file out of GitHub.
4. In **Deploy → Manage deployments → Edit**, select **New version** and set **Execute as: Me** and **Who has access: Anyone**. The iframe bridge must load without prompting for Google sign-in; the API still checks account emails.
5. Keep the existing `/exec` address in the root `config.js`.

Do not commit OAuth tokens, transaction data, the spreadsheet ID, or the private account list.
