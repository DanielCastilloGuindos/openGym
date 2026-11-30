// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Media from './Media.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => {
  const state = { S: { gifSize: 'full' } }
  state.snapshot = () => ({
    S: state.S,
    update: mut => {
      const next = structuredClone(state.S)
      mut(next)
      state.S = next
    },
  })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => selector(mocks.snapshot())
  useStore.getState = mocks.snapshot
  return { useStore }
})

const EX = { id: 'bench', n: 'bench press', gif: 'bench.gif', img: 'bench.jpg' }

let host, root
beforeEach(() => {
  mocks.S = { gifSize: 'full' }
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = props => act(() => root.render(<Media ex={EX} {...props} />))

describe('Media gifSize', () => {
  it('renders the full animation by default and toggles to mini in the workout', () => {
    mount({ minimizable: true })
    expect(host.querySelector('.exmedia img')).toBeTruthy()
    expect(host.querySelector('.exmedia.mini')).toBeFalsy()
    act(() => { host.querySelector('.giftoggle').click() })
    expect(mocks.S.gifSize).toBe('mini')
    mount({ minimizable: true })
    expect(host.querySelector('.exmedia.mini')).toBeTruthy()
  })

  it("renders nothing at all in the workout when gifSize is 'off'", () => {
    mocks.S = { gifSize: 'off' }
    mount({ minimizable: true })
    expect(host.querySelector('.exmedia')).toBeFalsy()
    expect(host.querySelector('img')).toBeFalsy()
    expect(host.innerHTML).toBe('')
  })

  it("'off' only applies to the workout — the detail sheet (not minimizable) still shows media", () => {
    mocks.S = { gifSize: 'off' }
    mount({})
    expect(host.querySelector('.exmedia img')).toBeTruthy()
  })

  it('treats a legacy/unknown value as full', () => {
    mocks.S = { gifSize: 'huge' }
    mount({ minimizable: true })
    expect(host.querySelector('.exmedia img')).toBeTruthy()
    expect(host.querySelector('.exmedia.mini')).toBeFalsy()
  })

  it('uses an extended exercise video when video format is selected', () => {
    mocks.S = { gifSize: 'full', mediaType: 'video' }
    mount({ ex: { ...EX, id: 'ext_video', video: 'https://example.test/bench.mp4' } })
    expect(host.querySelector('.exmedia video')).toBeTruthy()
    expect(host.querySelector('.exmedia img')).toBeFalsy()
  })

  it('falls back from a failed video to the still image', () => {
    mocks.S = { gifSize: 'full', mediaType: 'video' }
    mount({ ex: { ...EX, id: 'ext_video', video: 'https://example.test/bench.mp4' } })
    act(() => { host.querySelector('.exmedia video').dispatchEvent(new Event('error')) })
    expect(host.querySelector('.exmedia video')).toBeFalsy()
    expect(host.querySelector('.exmedia img')).toBeTruthy()
  })

  it('renders video-only exercises and shows a neutral tile if the video fails', () => {
    mocks.S = { gifSize: 'full', mediaType: 'video' }
    mount({ ex: { id: 'ext_video_only', n: 'video only', video: 'https://example.test/only.mp4' } })
    expect(host.querySelector('.exmedia video')).toBeTruthy()
    act(() => { host.querySelector('.exmedia video').dispatchEvent(new Event('error')) })
    expect(host.querySelector('.exmedia-x')).toBeTruthy()
  })
})
