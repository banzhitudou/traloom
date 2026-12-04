import { ipcMain } from './secure-ipc'
import { getDb } from '../db'
import { getReaderVocabulary, type KnownVocabularyEntry } from '../services/reader-vocabulary'
import type { VocabularySuggestion } from '@shared/types'
import { sourceTerms, type SourceTerm } from '../../shared/glossary-check'

export function registerVocabularyHandlers(): void {
  ipcMain.handle('vocabulary:suggestions', (_event, paragraphId: number): VocabularySuggestion[] => {
    const db = getDb()
    const paragraph = db.prepare('SELECT en_text FROM paragraph WHERE id=?').get(paragraphId) as { en_text: string } | undefined
    if (!paragraph) return []
    const terms = db.prepare('SELECT en, zh, note, aliases FROM glossary ORDER BY length(en) DESC').all() as (Omit<KnownVocabularyEntry, 'source'> & SourceTerm)[]
    return getReaderVocabulary(paragraph.en_text, terms.flatMap(term => sourceTerms(term).map(en => ({ en, zh: term.zh, note: term.note, source: 'glossary' }))), 10)
  })
}
