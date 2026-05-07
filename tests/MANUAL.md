# Manual smoke test

Run after `npm run package`. The DMG is in `out/`.

1. Open the DMG, drag **Improve Text** to **/Applications**.
2. Launch it once from /Applications. (Right-click → Open if Gatekeeper warns.)
3. Verify:
   - Tray icon appears in the menu bar.
   - `~/Library/Services/ImproveText.workflow` exists.
   - `~/Library/Logs/ImproveText/main.log` shows "Service installed.".
4. Open Notes (or any text editor). Type a sentence with informal phrasing. Select it.
5. Right-click → Services → **Improve Text**. (If not visible: System Settings → Keyboard → Keyboard Shortcuts → Services → Text → enable.)
6. Modal appears, loading spinner, then 3 cards.
7. Click card #2 → modal closes → ⌘V in Notes pastes that variant.
8. Trigger again with no selection: modal shows "No text was selected.".
9. Trigger again, then close laptop / disable network → expect "Claude failed" error with Retry.
10. Tray → Uninstall → confirm → Services menu entry disappears within ~10 seconds (`pbs -update` cycle).
