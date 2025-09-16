/**
 * Supabase Client Configuration and Helper Functions
 * 
 * This module handles all database interactions for the survey platform,
 * including CRUD operations for surveys, questions, responses, and answers.
 */

import { createClient } from "@supabase/supabase-js";

// Read from Vite env: define VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Supabase client instance
 * @type {import('@supabase/supabase-js').SupabaseClient|null}
 */
export const supabase = (() => {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  return createClient(supabaseUrl, supabaseAnonKey);
})();



/**
 * Convert a string to URL-friendly slug format
 * @param {string} str - Input string to slugify
 * @returns {string} URL-safe slug (max 80 characters)
 */
function slugify(str) {
  return String(str || "").toLowerCase().trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

/**
 * Extract questions from SurveyJS JSON for analytics table
 * @param {Object} surveyJson - SurveyJS survey definition
 * @returns {Array} Array of question objects for database storage
 */
function extractQuestionsFromSurvey(surveyJson) {
  const results = [];
  let pos = 0;
  function scanElements(elements = []) {
    for (const el of elements) {
      if (!el) continue;
      if (el.elements) scanElements(el.elements); // panel/paneldynamic
      if (el.type) {
        results.push({
          question_name: el.name || `q_${pos + 1}`,
          question_type: el.type,
          position: ++pos,
          required: !!el.isRequired,
          settings: el
        });
      }
    }
  }
  (surveyJson?.pages || []).forEach(p => scanElements(p.elements));
  return results;
}

/**
 * Save a new survey to the database
 * @param {Object} params - Survey parameters
 * @param {string} params.title - Survey title
 * @param {Object} params.json - SurveyJS JSON definition
 * @param {boolean} [params.publish=true] - Whether to publish the survey immediately
 * @returns {Promise<Object>} Survey data with ID and slug
 */
export async function saveSurvey({ title, json, publish = true }) {
  if (!supabase) throw new Error("Supabase not configured");
  const baseSlug = slugify(title);
  const status = publish ? "published" : "draft";
  let surveyId;
  // Try insert with base slug, then with a random suffix if duplicate, then with null slug as a last resort
  const tryInserts = [
    { slug: baseSlug || null },
    { slug: baseSlug ? `${baseSlug}-${Math.random().toString(36).slice(2,6)}` : null },
    { slug: null }
  ];
  let lastErr = null;
  for (const attempt of tryInserts) {
    const payload = { title, definition: json, status, slug: attempt.slug };
    const { data, error } = await supabase
      .from("surveys")
      .insert(payload)
      .select("id").single();
    if (!error && data?.id) { surveyId = data.id; lastErr = null; break; }
    // If it's a duplicate slug, loop to next attempt; else bail
    if (error?.code !== "23505") { lastErr = error; break; }
    lastErr = error;
  }
  if (!surveyId) throw lastErr || new Error("Failed to create survey");

  // Sync questions snapshot for analytics
  const questions = extractQuestionsFromSurvey(json).map(q => ({ ...q, survey_id: surveyId }));
  if (questions.length) {
    const { error: qErr } = await supabase
      .from("survey_questions")
      .upsert(questions, { onConflict: "survey_id,question_name" });
    // Question sync failed - non-critical for survey saving
  }

  return surveyId;
}

export async function getSurvey(id) {
  if (!supabase) throw new Error("Supabase not configured");
  const { data, error } = await supabase
    .from("surveys")
    .select("id, title, definition, status, created_at")
    .eq("id", id)
    .single();
  if (error) throw error;
  return data;
}

export async function recordStartResponse({ surveyId, respondentId = null, clientInfo = {} }) {
  if (!supabase) throw new Error("Supabase not configured");
  // Avoid needing SELECT permissions by generating the id client-side
  const responseId = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const { error } = await supabase
    .from("survey_responses")
    .insert({ id: responseId, survey_id: surveyId, respondent_id: respondentId, client_info: clientInfo });
  if (error) throw error;
  return responseId;
}

export async function submitResponse({ responseId, answers = [], durationMs = null, meta = {} }) {
  if (!supabase) throw new Error("Supabase not configured");
  // Build a compact answers map for snapshotting in response meta
  const answersMap = Array.isArray(answers)
    ? answers.reduce((acc, a) => { acc[a.question_name] = a.value; return acc; }, {})
    : {};
  const mergedMeta = { ...meta, answersMap };
  const { error: upErr } = await supabase
    .from("survey_responses")
    .update({ submitted_at: new Date().toISOString(), duration_ms: durationMs, meta: mergedMeta })
    .eq("id", responseId);
  if (upErr) throw upErr;

  // answers: [{ question_name, value }]
  const payload = answers.map(a => ({
    response_id: responseId,
    survey_id: meta.survey_id,
    question_name: a.question_name,
    value: a.value
  }));
  if (payload.length) {
    // Insert and ignore duplicates to avoid needing UPDATE RLS for upsert
    const { error: ansErr } = await supabase
      .from("survey_answers")
      .insert(payload, { onConflict: "response_id,question_name", ignoreDuplicates: true });
    if (ansErr) throw ansErr;
  return { insertedAnswers: payload.length };
  }
  return { insertedAnswers: 0 };
}

