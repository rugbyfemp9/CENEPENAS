<script>
  // "¿Has olvidado tu contraseña?" del overlay de acceso (src/shell/AuthOverlay.svelte):
  // pide el email y Supabase manda el enlace para crear una contraseña nueva.
  import { t } from '../lib/i18n.svelte.js';
  import { authUi, forgotForm, showAuthView, handleForgotPassword, authMessage } from './auth.svelte.js';
</script>

<div id="auth-forgot-view" style:display={authUi.view === 'forgot' ? 'block' : 'none'}>
  <h3>{t('auth.forgotTitle')}</h3>
  <p class="auth-help">{t('auth.forgotHelp')}</p>
  <div class="auth-field-group">
    <label>{t('profile.email')}
      <input type="email" id="forgot-email-input" placeholder={t('auth.emailPlaceholder')} autocomplete="username" bind:value={forgotForm.email}>
    </label>
  </div>
  <div class="auth-error" id="forgot-message" style:color={forgotForm.color}>{forgotForm.message ? authMessage(forgotForm.message) : ''}</div>
  <button class="btn auth-submit-btn" onclick={handleForgotPassword}>{t('auth.sendResetLink')}</button>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_missing_attribute -->
  <div class="auth-switch"><a onclick={() => showAuthView('login')}>{t('auth.backToLogin')}</a></div>
</div>
