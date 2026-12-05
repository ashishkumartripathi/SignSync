import assert from 'node:assert/strict'
import test from 'node:test'

import {
  appendToken,
  backspace,
  createTranscript,
  normaliseForCopy,
  pushReading,
} from '../src/transcript.js'

const reading = (token, state = 'recognised') => ({ state, shape: { token } })

test('a token needs three agreeing frames before it is committed', () => {
  const state = createTranscript(3)
  assert.equal(pushReading(state, reading('HELLO'), 0).committed, false)
  assert.equal(pushReading(state, reading('HELLO'), 10).committed, false)
  assert.equal(pushReading(state, reading('HELLO'), 20).committed, true)
})

test('a different token resets the streak', () => {
  const state = createTranscript(3)
  pushReading(state, reading('HELLO'), 0)
  pushReading(state, reading('HELLO'), 10)
  pushReading(state, reading('STOP'), 20)
  assert.equal(pushReading(state, reading('HELLO'), 30).committed, false)
})

test('a rejected reading clears the streak', () => {
  const state = createTranscript(2)
  pushReading(state, reading('HELLO'), 0)
  pushReading(state, null, 10)
  assert.equal(pushReading(state, reading('HELLO'), 20).committed, false)
})

test('unknown and ambiguous readings never commit', () => {
  const state = createTranscript(1)
  assert.equal(pushReading(state, { state: 'unknown', shape: null }, 0).committed, false)
  assert.equal(pushReading(state, { state: 'ambiguous', shape: null }, 10).committed, false)
})

test('the same token cannot be committed twice inside the cooldown', () => {
  const state = createTranscript(1)
  assert.equal(pushReading(state, reading('HELLO'), 1000).committed, true)
  assert.equal(pushReading(state, reading('HELLO'), 1200).committed, false)
  assert.equal(pushReading(state, reading('HELLO'), 2500).committed, true)
})

test('appendToken separates words and never doubles a space', () => {
  assert.equal(appendToken('', 'HELLO'), 'HELLO')
  assert.equal(appendToken('HELLO', 'STOP'), 'HELLO STOP')
  assert.equal(appendToken('HELLO ', 'STOP'), 'HELLO STOP')
})

test('the space token behaves as a separator, not a trailing space', () => {
  assert.equal(appendToken('', ' '), '')
  assert.equal(appendToken('HELLO', ' '), 'HELLO ')
  assert.equal(appendToken('HELLO ', ' '), 'HELLO ')
})

test('backspace removes the last word and keeps one separator', () => {
  assert.equal(backspace('HELLO STOP'), 'HELLO ')
  assert.equal(backspace('HELLO'), '')
  assert.equal(backspace(''), '')
})

test('copy normalises whitespace', () => {
  assert.equal(normaliseForCopy('  HELLO   STOP \n'), 'HELLO STOP')
})
