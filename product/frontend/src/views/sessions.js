/** Saved reading sessions: open one into the transcript, export it, delete it. */

import { api } from '../api.js'
import { icon } from '../icons.js'
import { el, formatTime, toast } from '../ui.js'

export function SessionsView({ store, navigate }) {
  const list = el('ul', { class: 'list' }, el('li', { class: 'empty' }, 'Loading sessions…'))
  const summary = el('span', { class: 'small muted' }, '')

  async function open(id) {
    try {
      const session = await api.session(id)
      const text = (session.entries || []).map((entry) => entry.token).join(' ').trim()
      store.transcript = text
      store.sessionId = session.id
      store.sessionTitle = session.title
      toast('Session opened in the workspace.', 'ok')
      navigate('#/read')
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  async function exportTxt(id) {
    try {
      const text = await api.exportSession(id)
      const blob = new Blob([`${text.text}\n`], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      const link = el('a', { href: url, download: `signsync-${id}.txt` })
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  async function remove(id) {
    try {
      await api.deleteSession(id)
      toast('Session deleted.')
      if (store.sessionId === id) {
        store.sessionId = null
        store.sessionTitle = null
      }
      await refresh()
    } catch (error) {
      toast(error.message, 'error')
    }
  }

  async function refresh() {
    try {
      const { sessions } = await api.sessions()
      summary.textContent = sessions.length
        ? `${sessions.length} saved ${sessions.length === 1 ? 'session' : 'sessions'}`
        : ''
      if (!sessions.length) {
        list.replaceChildren(
          el('li', { class: 'empty' }, 'No sessions yet. Start one from the workspace and your committed shapes are saved here.'),
        )
        return
      }
      list.replaceChildren(
        ...sessions.map((session) => {
          const entries = session.entries ?? session.entryCount ?? null
          const meta = [entries !== null ? `${entries} entries` : null, formatTime(session.createdAt)]
            .filter(Boolean)
            .join(' · ')
          return el(
            'li',
            { class: 'row' },
            el(
              'div',
              { class: 'row__main' },
              el('div', { class: 'row__title' }, session.title),
              el('div', { class: 'row__meta' }, meta || '—'),
            ),
            el(
              'div',
              { class: 'row__actions' },
              el('button', { class: 'btn btn--small', type: 'button', onclick: () => open(session.id) }, 'Open'),
              el('button', { class: 'btn btn--small', type: 'button', onclick: () => exportTxt(session.id) }, icon('download', { size: 14 }), 'Export'),
              el('button', { class: 'btn btn--small btn--danger', type: 'button', onclick: () => remove(session.id) }, icon('trash', { size: 14 }), 'Delete'),
            ),
          )
        }),
      )
    } catch (error) {
      list.replaceChildren(el('li', { class: 'empty' }, `Could not load sessions: ${error.message}`))
    }
  }

  const element = el(
    'div',
    {},
    el(
      'header',
      { class: 'page__head' },
      el('p', { class: 'eyebrow' }, 'Sessions'),
      el('h1', {}, 'Saved readings.'),
      el(
        'p',
        { class: 'lede' },
        'Each session stores text and shape ids only. No frame, crop or landmark is ever written to disk.',
      ),
    ),
    el('div', { class: 'toolbar' }, summary),
    list,
  )

  void refresh()
  return { element, dispose() {} }
}
