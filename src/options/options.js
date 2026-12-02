/**
 * Options Page Controller for Nuvio for Google Search.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const cbFabFallback = document.getElementById('cb-fab-fallback');
  const cbAutoSearch = document.getElementById('cb-auto-search');
  const btnSave = document.getElementById('btn-save');
  const btnReset = document.getElementById('btn-reset-all');
  const statusEl = document.getElementById('save-status');

  function showStatus(text, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.style.color = isError ? '#e74c3c' : '#2ecc71';
    statusEl.classList.add('visible');
    setTimeout(() => {
      statusEl.classList.remove('visible');
    }, 2500);
  }

  // Load and populate fields
  async function loadSettings() {
    const settings = await window.NuvioStorage.getSettings();

    if (cbFabFallback) cbFabFallback.checked = settings.enableFabFallback !== false;
    if (cbAutoSearch) cbAutoSearch.checked = settings.autoSearchWeb !== false;
  }

  await loadSettings();

  // Save Settings
  if (btnSave) {
    btnSave.addEventListener('click', async () => {
      const newSettings = {
        enableFabFallback: cbFabFallback.checked,
        autoSearchWeb: cbAutoSearch.checked
      };

      const success = await window.NuvioStorage.saveSettings(newSettings);
      if (success) {
        showStatus('Settings saved successfully');
      } else {
        showStatus('Failed to save settings', true);
      }
    });
  }

  // Reset all settings
  if (btnReset) {
    btnReset.addEventListener('click', async () => {
      if (confirm('Reset all extension settings to their initial defaults?')) {
        await window.NuvioStorage.resetSettings();
        await loadSettings();
        showStatus('All settings restored to default');
      }
    });
  }
});
