// Repository-only OL-3C candidate. Server authorization remains mandatory.
import { createVerifiedRest, TechnicalSessionError } from './technical-verified-rest.mjs';
export const TECHNICAL_REF = 'ulgrfumbwjovbjzjiems';
export const TECHNICAL_ORIGIN = `https://${TECHNICAL_REF}.supabase.co`;
export const RESOURCES = Object.freeze({
  japanese_unified_words: ['GET'], japanese_unified_word_books: ['GET'],
  japanese_self_study_topics: ['GET'], japanese_self_study_words: ['GET'],
  japanese_unified_user_progress: ['GET'], japanese_v_words_per_day: ['GET'],
  japanese_vocabulary: ['GET'], japanese_v_vocabulary_full: ['GET'],
  japanese_user_reviews: ['GET', 'POST'], japanese_user_markings: ['GET', 'POST'],
  japanese_daily_test_log: ['POST']
});
export function createWritingTechnical({ url, key, createClient, fetchImpl, onInvalidate }) {
  if (url !== TECHNICAL_ORIGIN) throw new TechnicalSessionError('TECHNICAL_PROJECT_REQUIRED');
  return createVerifiedRest({ projectRef: TECHNICAL_REF, publishableKey: key,
    createClient, fetchImpl, resources: RESOURCES, onInvalidate });
}
export function splitPath(path) {
  const i = path.indexOf('?');
  const name = i < 0 ? path : path.slice(0, i), query = i < 0 ? '' : path.slice(i + 1);
  if (!Object.hasOwn(RESOURCES, name)) throw new TechnicalSessionError('TECHNICAL_RESOURCE_DENIED');
  return { name, query };
}
export function assertOwner(lease, owner) {
  // Preserve the configured legacy identifier. Never silently remap old rows.
  if (!owner || lease.uid !== owner) throw new TechnicalSessionError('TECHNICAL_OWNER_MAPPING_REQUIRED');
}
export function assertLogTable(name) {
  if (name && name !== 'japanese_daily_test_log')
    throw new TechnicalSessionError('TECHNICAL_LOG_REVIEW_REQUIRED');
}
export function assertRetryState(receipt) {
  // These legacy aggregate writes have no durable transactional receipt. A lost
  // acknowledgement cannot be replayed safely, even if a recent sid is absent.
  if (receipt && receipt.state !== 'complete')
    throw new TechnicalSessionError('TECHNICAL_RECONCILIATION_REQUIRED');
}
