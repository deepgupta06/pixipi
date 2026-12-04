import type { Creation } from './api'

/** Who the picture should show: a person, nobody, or not decided yet. */
export type Who = number | 'nobody' | null

/** What is filled in for a new picture. Each screen that makes pictures has its own. */
export interface PictureSettings {
  prompt: string
  avoid: string
  size: string
  style: string
  count: number
  seed: string
  /** Null until the user moves the slider. */
  steps: number | null
  expand: boolean
  detail: number
  lighting: boolean
  who: Who
  /** The body to give a known person, since a face does not show it. Empty: not specified. */
  build: string
}

export const NO_SETTINGS: PictureSettings = {
  prompt: '',
  avoid: '',
  size: 'square',
  style: '',
  count: 1,
  seed: '',
  steps: null,
  expand: true,
  detail: 1,
  lighting: false,
  who: null,
  build: '',
}

/** The settings an earlier picture was made with, to make it again or to start from. */
export function settingsOf({ params }: Creation): PictureSettings {
  return {
    prompt: params.prompt ?? '',
    avoid: params.negative_prompt ?? '',
    size: params.size ?? 'square',
    style: params.style ?? '',
    count: 1,
    seed: params.seed !== undefined ? String(params.seed) : '',
    steps: params.steps ?? null,
    expand: params.expand ?? true,
    detail: params.detail ?? 1,
    lighting: params.lighting ?? false,
    who: params.person_id ?? null,
    build: params.build ?? '',
  }
}
