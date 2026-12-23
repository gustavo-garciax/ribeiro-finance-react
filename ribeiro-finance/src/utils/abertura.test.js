import test from 'node:test'
import assert from 'node:assert/strict'
import { ehAbertura, ficouFora, TEMPO_FORA } from './abertura.js'

const agora = 1_800_000_000_000

test('entrar pelo endereço, atalho ou aba nova é abrir', () => {
  assert.equal(ehAbertura({ tipo: 'navigate', saiuEm: null, agora }), true)
  assert.equal(ehAbertura({ tipo: 'navigate', saiuEm: agora - 1000, agora }), true)
  assert.equal(ehAbertura({ tipo: undefined, saiuEm: null, agora }), true)
})

test('recarregar ou usar o Voltar no meio do uso não é abrir', () => {
  for (const tipo of ['reload', 'back_forward']) {
    assert.equal(ehAbertura({ tipo, saiuEm: null, agora }), false)
    assert.equal(ehAbertura({ tipo, saiuEm: agora - 1000, agora }), false)
  }
})

test('o celular recarregar a aba depois de um bom tempo é abrir', () => {
  assert.equal(ehAbertura({ tipo: 'reload', saiuEm: agora - TEMPO_FORA, agora }), true)
})

test('ficar fora só conta a partir de 30 minutos', () => {
  assert.equal(ficouFora(agora - TEMPO_FORA + 1, agora), false)
  assert.equal(ficouFora(agora - TEMPO_FORA, agora), true)
  assert.equal(ficouFora(null, agora), false)
  assert.equal(ficouFora(NaN, agora), false)
})
