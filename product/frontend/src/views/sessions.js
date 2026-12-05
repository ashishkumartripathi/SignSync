/** Saved reading sessions: open one into the transcript, export it, delete it. */

import { api } from '../api.js'
import { el, formatTime, toast } from '../ui.js'

export function SessionsView({ store, navigate }) {
  const list = el('ul', { class: 'list' }, el('li', { class: 'empty' }, 'Loading sessions…'))
  const summary = el('p', { class: 'muted small' }, '')

  async function refresh() {
    try {
      const { sessions } = await api.sessions()
      summary.textContent = sessions.length
        ? `${sessions.length} saved ${sessions.length === 1 ? 'session' : 'sessions'}`
        : 'Nothing saved yet.'
      if (!sessions.length) {
        list.replaceChildren(
          el(
            'li',
            { class: 'empty' },
            'No sessions yet. Start one while reading and every committed shape is saved here.',
          ),
        )
        return
      }
      list.replaceChildren(
        ...sessions.map((session) =>
          el(
            'li',
            { class: 'row' },
            el(
              'div',
              { class: 'row__main' },
              el('span', { class: 'row__title' }, session.title),
              el(
                'span',
                { class: 'row__sub' },
                `${session.entries} ${session.entries === 1 ? 'entry' : 'entries'} · updated ${formatTime(session.updatedAt)}`,
              ),
            ),
            el(
              'div',
              { class: 'row__actions' },
              el(
                'button',
                {
                  class: 'btn btn--small',
                  type: 'button',
                  onclick: async () => {
                    const payload = await api.exportSession(session.id)
                    store.transcript = payload.text
                    store.sessionId = session.id
                    store.sessionTitle = session.title
                    toast('Opened into the transcript.', 'ok')
                    navigate('#/read')
                  },
                },
                'Open',
              ),
              el(
                'button',
                {
                  class: 'btn btn--small',
                  type: 'button',
                  onclick: async () => {
                    const payload = await api.exportSession(session.id)
                    const blob = new Blob([`${payload.text}\n`], { type: 'text/plain' })
                    const url = URL.createObjectURL(blob)
                    const link = el('a', { href: url, download: `${session.title}.txt` })
                    document.body.append(link)
                    link.click()
                    link.remove()
                    URL.revokeObjectURL(url)
                  },
                },
                'Export',
              ),
              el(
                'button',
                {
                  class: 'btn btn--small btn--danger',
                  type: 'button',
                  onclick: async () => {
                    try {
                      await api.deleteSession(session.id)
                      if (store.sessionId === session.id) {
                        store.sessionId = null
                        store.sessionTitle = null
                      }
                      toast('Session deleted.')
                      await refresh()
                    } catch (error) {
                      toast(error.message, 'error')
                    }
                  },
                },
                'Delete',
              ),
            ),
          ),
        ),
      )
    } catch (error) {
      list.replaceChildren(el('li', { class: 'empty' }, `Could not load sessions: ${error.message}`))
    }
  }

  const element = el(
    'div',
    {},
    el('p', { class: 'eyebrow' }, '03 · Sessions'),
    el('h1', {}, 'Saved readings.'),
    el(
      'p',
      { class: 'lede' },
      'A session stores the tokens you committed — text only. Frames, crops and landmarks are never written to storage, so deleting a session deletes everything that existed.',
    ),
    summary,
    list,
  )

  void refresh()

  return { element, dispose() {} }
}
