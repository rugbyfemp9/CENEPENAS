<script>
  // Contraseña nueva: se muestra al abrir el enlace del email de "Recuperar contraseña"
  // (evento PASSWORD_RECOVERY de Supabase, ver src/main.js).
  import { t } from '../lib/i18n.svelte.js';
  import { authUi, newPasswordForm, handleNewPassword, authMessage } from './auth.svelte.js';
</script>

<div id="auth-new-password-view" style:display={authUi.view === 'newPassword' ? 'block' : 'none'}>
  <h3>{t('auth.newPasswordTitle')}</h3>
  <div class="auth-field-group">
    <label>{t('auth.newPassword')}
      <input type="password" id="new-password-input" placeholder={t('auth.passwordPlaceholder')} autocomplete="new-password" bind:value={newPasswordForm.password}>
    </label>
    <label>{t('auth.repeatPassword')}
      <input type="password" id="new-password-repeat-input" placeholder={t('auth.passwordPlaceholder')} autocomplete="new-password" bind:value={newPasswordForm.repeat}>
    </label>
  </div>
  <div class="auth-error" id="new-password-error">{newPasswordForm.error ? authMessage(newPasswordForm.error) : ''}</div>
  <button class="btn auth-submit-btn" onclick={handleNewPassword}>{t('auth.saveNewPassword')}</button>
</div>
