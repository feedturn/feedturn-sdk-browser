import type { FeedbackSDKConfig } from './types'

type WidgetStep = 'type' | 'form' | 'submitting' | 'success' | 'error'

const LABELS = {
  en: {
    trigger: 'Feedback',
    titleType: 'What kind of feedback?',
    bug: 'Bug report',
    feature: 'Feature request',
    improvement: 'Improvement',
    other: 'Other',
    titleForm: 'Tell us more',
    placeholderTitle: 'Short title',
    placeholderDesc: 'Describe the issue or suggestion…',
    severity: 'Severity',
    critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low',
    screenshot: 'Include screenshot',
    submit: 'Send feedback',
    submitting: 'Sending…',
    successTitle: 'Thank you!',
    successBody: 'Your feedback has been received.',
    trackLink: 'Track your feedback',
    error: 'Something went wrong. Please try again.',
    close: '×',
    back: '←',
  },
  fr: {
    trigger: 'Feedback',
    titleType: 'Quel type de retour ?',
    bug: 'Rapport de bug',
    feature: "Demande de fonctionnalité",
    improvement: 'Amélioration',
    other: 'Autre',
    titleForm: 'Dites-nous en plus',
    placeholderTitle: 'Titre court',
    placeholderDesc: 'Décrivez le problème ou la suggestion…',
    severity: 'Criticité',
    critical: 'Critique', high: 'Haute', medium: 'Moyenne', low: 'Faible',
    screenshot: "Inclure une capture d'écran",
    submit: 'Envoyer',
    submitting: 'Envoi…',
    successTitle: 'Merci !',
    successBody: 'Votre retour a bien été reçu.',
    trackLink: 'Suivre mon retour',
    error: 'Une erreur est survenue. Veuillez réessayer.',
    close: '×',
    back: '←',
  },
}

export class FeedbackWidget {
  private container: HTMLElement | null = null
  private panel: HTMLElement | null = null
  private step: WidgetStep = 'type'
  private selectedType = 'bug'
  private selectedSeverity = 'medium'
  private title = ''
  private description = ''
  private includeScreenshot = true
  private trackingToken: string | null = null
  private readonly t: typeof LABELS['en']

  constructor(
    private readonly config: Required<FeedbackSDKConfig>,
    private readonly onSubmit: (
      type: string,
      severity: string,
      title: string,
      description: string,
      includeScreenshot: boolean,
    ) => Promise<{ trackingToken: string }>,
  ) {
    this.t = LABELS[config.locale] ?? LABELS['en']
  }

  render() {
    this.container = document.createElement('div')
    this.container.id = 'feedsense-root'
    document.body.appendChild(this.container)

    this.injectStyles()
    this.renderTrigger()
  }

  /** Open the feedback panel pre-configured for a behavioral signal trigger. */
  openWithContext(signalType: string) {
    if (this.panel) return // already open
    // All behavioral triggers pre-select 'bug' type and jump to the form directly
    this.selectedType = 'bug'
    if (signalType === 'form_abandon') {
      this.description = ''
      this.title = ''
      this.step = 'form'
    }
    this.openPanel()
  }

  destroy() {
    this.container?.remove()
    this.container = null
  }

  private injectStyles() {
    if (document.getElementById('feedsense-styles')) return
    const style = document.createElement('style')
    style.id = 'feedsense-styles'
    const c = this.config.primaryColor
    style.textContent = `
      #feedsense-root { font-family: system-ui, sans-serif; }
      .fs-trigger {
        position: fixed; z-index: 99998; cursor: pointer;
        background: ${c}; color: #fff;
        border: none; border-radius: 24px;
        padding: 10px 18px; font-size: 14px; font-weight: 600;
        box-shadow: 0 4px 12px rgba(0,0,0,.2); transition: transform .15s;
      }
      .fs-trigger:hover { transform: scale(1.04); }
      .fs-panel {
        position: fixed; z-index: 99999; background: #fff;
        border-radius: 16px; box-shadow: 0 8px 40px rgba(0,0,0,.18);
        width: 340px; overflow: hidden;
        animation: fsSlideIn .2s ease;
      }
      @keyframes fsSlideIn { from { opacity:0; transform: translateY(8px); } to { opacity:1; transform: none; } }
      .fs-header {
        background: ${c}; color: #fff;
        padding: 14px 16px; display: flex; align-items: center; justify-content: space-between;
      }
      .fs-header-title { font-weight: 700; font-size: 15px; }
      .fs-close, .fs-back {
        background: none; border: none; color: rgba(255,255,255,.8);
        cursor: pointer; font-size: 18px; padding: 0 4px; line-height: 1;
      }
      .fs-body { padding: 16px; }
      .fs-type-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
      .fs-type-btn {
        padding: 12px 8px; border: 2px solid #e5e7eb; border-radius: 10px;
        background: #fff; cursor: pointer; font-size: 13px; font-weight: 500;
        color: #374151; text-align: center; transition: all .15s;
      }
      .fs-type-btn:hover, .fs-type-btn.active { border-color: ${c}; color: ${c}; background: ${c}18; }
      .fs-input {
        width: 100%; box-sizing: border-box;
        border: 1.5px solid #e5e7eb; border-radius: 8px;
        padding: 9px 11px; font-size: 13px; outline: none;
        font-family: inherit; resize: vertical; transition: border-color .15s;
        margin-bottom: 10px;
      }
      .fs-input:focus { border-color: ${c}; }
      .fs-label { font-size: 12px; font-weight: 600; color: #6b7280; margin-bottom: 6px; display: block; }
      .fs-severity { display: flex; gap: 6px; margin-bottom: 10px; }
      .fs-sev-btn {
        flex: 1; padding: 6px 4px; border: 1.5px solid #e5e7eb;
        border-radius: 6px; background: #fff; cursor: pointer;
        font-size: 11px; font-weight: 500; color: #6b7280;
        text-align: center; transition: all .15s;
      }
      .fs-sev-btn.active { border-color: ${c}; color: ${c}; background: ${c}18; }
      .fs-checkbox-row { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; font-size: 13px; color: #374151; }
      .fs-submit {
        width: 100%; padding: 11px; background: ${c}; color: #fff;
        border: none; border-radius: 8px; font-size: 14px; font-weight: 600;
        cursor: pointer; transition: opacity .15s;
      }
      .fs-submit:disabled { opacity: .6; cursor: not-allowed; }
      .fs-success { text-align: center; padding: 24px 16px; }
      .fs-success h3 { font-size: 18px; font-weight: 700; margin: 0 0 6px; color: #111827; }
      .fs-success p { font-size: 13px; color: #6b7280; margin: 0 0 14px; }
      .fs-track-link { color: ${c}; font-size: 13px; font-weight: 600; text-decoration: none; }
      .fs-error-msg { font-size: 13px; color: #ef4444; margin-bottom: 10px; }
    `
    document.head.appendChild(style)
  }

  private renderTrigger() {
    const btn = document.createElement('button')
    btn.className = 'fs-trigger'
    btn.textContent = this.t.trigger
    btn.setAttribute('aria-label', this.t.trigger)
    this.applyPosition(btn)
    btn.addEventListener('click', () => this.openPanel())
    this.container!.appendChild(btn)
  }

  private applyPosition(el: HTMLElement) {
    const [v, h] = this.config.position.split('-') as ['bottom' | 'top', 'right' | 'left']
    el.style[v] = '20px'
    el.style[h] = '20px'
  }

  private openPanel() {
    if (this.panel) return
    this.step = 'type'
    this.panel = document.createElement('div')
    this.panel.className = 'fs-panel'
    this.applyPanelPosition()
    this.renderPanel()
    this.container!.appendChild(this.panel)
  }

  private applyPanelPosition() {
    if (!this.panel) return
    const [v, h] = this.config.position.split('-') as ['bottom' | 'top', 'right' | 'left']
    this.panel.style[v] = '68px'
    this.panel.style[h] = '20px'
  }

  private closePanel() {
    this.panel?.remove()
    this.panel = null
  }

  private renderPanel() {
    if (!this.panel) return
    this.panel.innerHTML = ''

    // Header
    const header = document.createElement('div')
    header.className = 'fs-header'

    if (this.step === 'form') {
      const back = document.createElement('button')
      back.className = 'fs-back'
      back.textContent = this.t.back
      back.addEventListener('click', () => { this.step = 'type'; this.renderPanel() })
      header.appendChild(back)
    } else {
      const spacer = document.createElement('span')
      spacer.style.width = '24px'
      header.appendChild(spacer)
    }

    const title = document.createElement('span')
    title.className = 'fs-header-title'
    title.textContent = this.step === 'form' ? this.t.titleForm
      : this.step === 'success' ? this.t.successTitle
      : this.t.titleType
    header.appendChild(title)

    if (this.step !== 'submitting') {
      const close = document.createElement('button')
      close.className = 'fs-close'
      close.textContent = this.t.close
      close.addEventListener('click', () => this.closePanel())
      header.appendChild(close)
    }

    this.panel.appendChild(header)

    // Body
    const body = document.createElement('div')
    body.className = 'fs-body'

    if (this.step === 'type') this.renderTypeStep(body)
    else if (this.step === 'form') this.renderFormStep(body)
    else if (this.step === 'submitting') {
      const p = document.createElement('p')
      p.style.cssText = 'text-align:center;color:#6b7280;font-size:14px;padding:12px 0'
      p.textContent = this.t.submitting
      body.appendChild(p)
    }
    else if (this.step === 'success') this.renderSuccess(body)
    else if (this.step === 'error') this.renderError(body)

    this.panel.appendChild(body)
  }

  private renderTypeStep(body: HTMLElement) {
    const grid = document.createElement('div')
    grid.className = 'fs-type-grid'

    const types = [
      { value: 'bug', label: this.t.bug },
      { value: 'feature_request', label: this.t.feature },
      { value: 'improvement', label: this.t.improvement },
      { value: 'other', label: this.t.other },
    ]

    for (const t of types) {
      const btn = document.createElement('button')
      btn.className = 'fs-type-btn' + (this.selectedType === t.value ? ' active' : '')
      btn.textContent = t.label
      btn.addEventListener('click', () => {
        this.selectedType = t.value
        this.step = 'form'
        this.renderPanel()
      })
      grid.appendChild(btn)
    }

    body.appendChild(grid)
  }

  private renderFormStep(body: HTMLElement) {
    // Title input
    const titleInput = document.createElement('input')
    titleInput.className = 'fs-input'
    titleInput.type = 'text'
    titleInput.placeholder = this.t.placeholderTitle
    titleInput.value = this.title
    titleInput.addEventListener('input', () => { this.title = titleInput.value })
    body.appendChild(titleInput)

    // Description textarea
    const desc = document.createElement('textarea')
    desc.className = 'fs-input'
    desc.rows = 4
    desc.placeholder = this.t.placeholderDesc
    desc.value = this.description
    desc.addEventListener('input', () => { this.description = desc.value })
    body.appendChild(desc)

    // Severity
    const sevLabel = document.createElement('span')
    sevLabel.className = 'fs-label'
    sevLabel.textContent = this.t.severity
    body.appendChild(sevLabel)

    const sevRow = document.createElement('div')
    sevRow.className = 'fs-severity'
    const severities = [
      { value: 'low', label: this.t.low },
      { value: 'medium', label: this.t.medium },
      { value: 'high', label: this.t.high },
      { value: 'critical', label: this.t.critical },
    ]
    for (const s of severities) {
      const btn = document.createElement('button')
      btn.className = 'fs-sev-btn' + (this.selectedSeverity === s.value ? ' active' : '')
      btn.textContent = s.label
      btn.addEventListener('click', () => {
        this.selectedSeverity = s.value
        sevRow.querySelectorAll('.fs-sev-btn').forEach((b) => b.classList.remove('active'))
        btn.classList.add('active')
      })
      sevRow.appendChild(btn)
    }
    body.appendChild(sevRow)

    // Screenshot checkbox
    if (this.config.screenshotEnabled) {
      const row = document.createElement('label')
      row.className = 'fs-checkbox-row'
      const cb = document.createElement('input')
      cb.type = 'checkbox'
      cb.checked = this.includeScreenshot
      cb.addEventListener('change', () => { this.includeScreenshot = cb.checked })
      row.appendChild(cb)
      row.appendChild(document.createTextNode(this.t.screenshot))
      body.appendChild(row)
    }

    // Submit button
    const submit = document.createElement('button')
    submit.className = 'fs-submit'
    submit.textContent = this.t.submit
    submit.addEventListener('click', () => this.handleSubmit())
    body.appendChild(submit)
  }

  private async handleSubmit() {
    if (!this.title.trim() || !this.description.trim()) return

    this.step = 'submitting'
    this.renderPanel()

    try {
      const result = await this.onSubmit(
        this.selectedType,
        this.selectedSeverity,
        this.title.trim(),
        this.description.trim(),
        this.includeScreenshot && this.config.screenshotEnabled,
      )
      this.trackingToken = result.trackingToken
      this.step = 'success'
    } catch {
      this.step = 'error'
    }

    this.renderPanel()
  }

  private renderSuccess(body: HTMLElement) {
    const div = document.createElement('div')
    div.className = 'fs-success'
    const h3 = document.createElement('h3')
    h3.textContent = this.t.successTitle
    const p = document.createElement('p')
    p.textContent = this.t.successBody
    div.appendChild(h3)
    div.appendChild(p)

    if (this.trackingToken) {
      const link = document.createElement('a')
      link.className = 'fs-track-link'
      link.href = `${window.location.origin}/track/${this.trackingToken}` // user-portal URL
      link.target = '_blank'
      link.rel = 'noopener'
      link.textContent = this.t.trackLink
      div.appendChild(link)
    }

    body.appendChild(div)
  }

  private renderError(body: HTMLElement) {
    const msg = document.createElement('p')
    msg.className = 'fs-error-msg'
    msg.textContent = this.t.error
    body.appendChild(msg)

    const retry = document.createElement('button')
    retry.className = 'fs-submit'
    retry.textContent = this.t.submit
    retry.addEventListener('click', () => this.handleSubmit())
    body.appendChild(retry)
  }
}
