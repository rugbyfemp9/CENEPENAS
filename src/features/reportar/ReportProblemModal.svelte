<script>
  import Modal from '../../lib/Modal.svelte';
  import { t } from '../../lib/i18n.svelte.js';
  import { reportForm, sendReport, SECTION_IDS, TEXT_MAX } from './reportar.svelte.js';

  const labelStyle = 'display:flex; flex-direction:column; gap:5px; font-size:12.5px; font-weight:600; color:var(--text-muted); text-transform:uppercase; letter-spacing:.04em;';
  // Los mismos campos que el modal de editar perfil.
  const selectStyle = "font-family:'Roboto',sans-serif; font-size:14px; padding:10px 12px; border-radius:10px; border:1.5px solid var(--line); color:var(--navy); background:var(--white);";
  const messages = { short: 'report.tooShort', error: 'report.error', limit: 'report.limit' };
</script>

<Modal id="report-problem-modal" bind:open={reportForm.open} boxStyle="max-width:420px;">
  {#if reportForm.status === 'sent'}
    <h3 style="margin-top:0;">{t('report.thanksTitle')}</h3>
    <p id="report-thanks" style="margin:10px 0 18px; color:var(--text-muted);">{t('report.thanks')}</p>
    <div class="modal-actions">
      <button class="btn" onclick={() => (reportForm.open = false)}>{t('report.close')}</button>
    </div>
  {:else}
    <h3 style="margin-top:0;">{t('report.title')}</h3>
    <p style="margin:6px 0 0; font-size:13.5px; color:var(--text-muted);">{t('report.intro')}</p>
    <div class="field-group" style="display:flex; flex-direction:column; gap:12px; margin:14px 0 18px;">
      <label style={labelStyle}>
        {t('report.sectionLabel')}
        <select id="report-section" style={selectStyle} bind:value={reportForm.section}>
          {#each SECTION_IDS as id (id)}
            <option value={id}>{t(`report.section.${id}`)}</option>
          {/each}
        </select>
      </label>
      <label style={labelStyle}>
        {t('report.textLabel')}
        <textarea id="report-text" maxlength={TEXT_MAX} placeholder={t('report.textPlaceholder')} style="min-height:120px;" bind:value={reportForm.text}></textarea>
      </label>
      {#if messages[reportForm.status]}
        <div id="report-message" role="alert" style="font-size:13px; color:var(--bad);">{t(messages[reportForm.status])}</div>
      {/if}
    </div>
    <div class="modal-actions">
      <button class="btn-ghost" onclick={() => (reportForm.open = false)}>{t('att.cancel')}</button>
      <button class="btn" disabled={reportForm.status === 'sending'} onclick={sendReport}>
        {reportForm.status === 'sending' ? t('report.sending') : t('report.send')}
      </button>
    </div>
  {/if}
</Modal>
