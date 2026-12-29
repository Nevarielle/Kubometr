// SPDX-License-Identifier: AGPL-3.0-only
// Kubometr by Nevarielle — https://github.com/Nevarielle/Kubometr. See NOTICE for the section 7(b) attribution term.
// Shared by the UI, binary format readers and preview worker.
export let locale='ru';
export function useLanguage(code){locale=code==='en'?'en':'ru'}
export function tr(ru,en){return locale==='en'?en:ru}
