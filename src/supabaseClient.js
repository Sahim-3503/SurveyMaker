/**
 * Supabase Client Configuration and Helper Functions
 *
 * This module handles all database interactions for the survey platform,
 * including CRUD operations for surveys, questions, responses, and answers.
 */

import {createClient} from "@supabase/supabase-js"

// Read from Vite env: define VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * Supabase client instance
 * @type {import('@supabase/supabase-js').SupabaseClient|null}
 */
export const supabase = (() => {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null
  }
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
})()

/**
 * Convert a string to URL-friendly slug format
 * @param {string} str - Input string to slugify
 * @returns {string} URL-safe slug (max 80 characters)
 */
function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80)
}

/**
 * Extract questions from SurveyJS JSON for analytics table
 * @param {Object} surveyJson - SurveyJS survey definition
 * @returns {Array} Array of question objects for database storage
 */
function extractQuestionsFromSurvey(surveyJson) {
  const results = []
  let pos = 0
  function scanElements(elements = []) {
    for (const el of elements) {
      if (!el) continue
      if (el.elements) scanElements(el.elements) // panel/paneldynamic
      if (el.type) {
        results.push({
          question_name: el.name || `q_${pos + 1}`,
          question_type: el.type,
          position: ++pos,
          required: !!el.isRequired,
          settings: el,
        })
      }
    }
  }
  ;(surveyJson?.pages || []).forEach((p) => scanElements(p.elements))
  return results
}

/**
 * Save a new survey to the database
 * @param {Object} params - Survey parameters
 * @param {string} params.title - Survey title
 * @param {Object} params.json - SurveyJS JSON definition
 * @param {boolean} [params.publish=true] - Whether to publish the survey immediately
 * @returns {Promise<Object>} Survey data with ID and slug
 */
export async function saveSurvey({title, json, publish = true}) {
  if (!supabase) throw new Error("Supabase not configured")

  // Get current user to set as owner
  const user = await getCurrentUser()
  const ownerId = user ? user.id : null

  const baseSlug = slugify(title)
  const status = publish ? "published" : "draft"
  let surveyId
  // Try insert with base slug, then with a random suffix if duplicate, then with null slug as a last resort
  const tryInserts = [
    {slug: baseSlug || null},
    {slug: baseSlug ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}` : null},
    {slug: null},
  ]
  let lastErr = null
  for (const attempt of tryInserts) {
    const payload = {
      title,
      definition: json,
      status,
      slug: attempt.slug,
      owner_id: ownerId, // Link survey to logged-in user
    }
    const {data, error} = await supabase.from("surveys").insert(payload).select("id").single()
    if (!error && data?.id) {
      surveyId = data.id
      lastErr = null
      break
    }
    // If it's a duplicate slug, loop to next attempt; else bail
    if (error?.code !== "23505") {
      lastErr = error
      break
    }
    lastErr = error
  }
  if (!surveyId) throw lastErr || new Error("Failed to create survey")

  // Sync questions snapshot for analytics
  const questions = extractQuestionsFromSurvey(json).map((q) => ({...q, survey_id: surveyId}))
  if (questions.length) {
    const {error: qErr} = await supabase
      .from("survey_questions")
      .upsert(questions, {onConflict: "survey_id,question_name"})
    // Question sync failed - non-critical for survey saving
  }

  return surveyId
}

export async function getSurvey(id) {
  if (!supabase) throw new Error("Supabase not configured")
  const {data, error} = await supabase
    .from("surveys")
    .select("id, title, definition, status, created_at")
    .eq("id", id)
    .single()
  if (error) throw error
  return data
}

export async function recordStartResponse({surveyId, respondentId = null, clientInfo = {}}) {
  if (!supabase) throw new Error("Supabase not configured")
  // Avoid needing SELECT permissions by generating the id client-side
  const responseId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`
  const {error} = await supabase
    .from("survey_responses")
    .insert({id: responseId, survey_id: surveyId, respondent_id: respondentId, client_info: clientInfo})
  if (error) throw error
  return responseId
}

export async function submitResponse({responseId, answers = [], durationMs = null, meta = {}}) {
  if (!supabase) throw new Error("Supabase not configured")
  // Build a compact answers map for snapshotting in response meta
  const answersMap = Array.isArray(answers)
    ? answers.reduce((acc, a) => {
        acc[a.question_name] = a.value
        return acc
      }, {})
    : {}
  const mergedMeta = {...meta, answersMap}
  const {error: upErr} = await supabase
    .from("survey_responses")
    .update({submitted_at: new Date().toISOString(), duration_ms: durationMs, meta: mergedMeta})
    .eq("id", responseId)
  if (upErr) throw upErr

  // answers: [{ question_name, value }]
  const payload = answers.map((a) => ({
    response_id: responseId,
    survey_id: meta.survey_id,
    question_name: a.question_name,
    value: a.value,
  }))
  if (payload.length) {
    // Insert and ignore duplicates to avoid needing UPDATE RLS for upsert
    const {error: ansErr} = await supabase
      .from("survey_answers")
      .insert(payload, {onConflict: "response_id,question_name", ignoreDuplicates: true})
    if (ansErr) throw ansErr
    return {insertedAnswers: payload.length}
  }
  return {insertedAnswers: 0}
}

// ============================================
// Authentication Functions
// ============================================

/**
 * Sign up a new user with email and password
 * @param {Object} params - Signup parameters
 * @param {string} params.email - User email
 * @param {string} params.password - User password
 * @param {string} params.username - Unique username
 * @param {string} [params.phone] - Optional phone number
 * @returns {Promise<Object>} User data and session
 */
export async function signUpWithEmail({email, password, username, phone = null}) {
  if (!supabase) throw new Error("Supabase not configured")

  // Check if username is already taken (use maybeSingle to avoid 406 error)
  const {data: existingProfile, error: checkError} = await supabase
    .from("profiles")
    .select("username")
    .eq("username", username)
    .maybeSingle()

  // Only throw error if there's a real database error (not 406)
  if (checkError && checkError.code !== "PGRST116") {
    throw checkError
  }

  if (existingProfile) {
    throw new Error("Username already taken")
  }

  // Sign up the user
  const {data: authData, error: authError} = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
        phone,
      },
    },
  })

  if (authError) {
    // Provide better error messages
    if (authError.message?.includes("User already registered")) {
      throw new Error("This email is already registered. Please log in or use a different email.")
    }
    throw authError
  }

  // Create profile entry
  if (authData.user) {
    const {error: profileError} = await supabase.from("profiles").insert({
      id: authData.user.id,
      username,
      email,
      phone,
    })

    if (profileError) {
      // If profile creation fails, the unique constraint will catch duplicates (409)
      if (profileError.code === "23505") {
        throw new Error("Username already taken")
      }
      throw profileError
    }
  }

  return authData
}

/**
 * Sign up a new user with phone and password
 * @param {Object} params - Signup parameters
 * @param {string} params.phone - User phone number
 * @param {string} params.password - User password
 * @param {string} params.username - Unique username
 * @returns {Promise<Object>} User data and session
 */
export async function signUpWithPhone({phone, password, username}) {
  if (!supabase) throw new Error("Supabase not configured")

  // Check if username is already taken (use maybeSingle to avoid 406 error)
  const {data: existingProfile, error: checkError} = await supabase
    .from("profiles")
    .select("username")
    .eq("username", username)
    .maybeSingle()

  // Only throw error if there's a real database error (not 406)
  if (checkError && checkError.code !== "PGRST116") {
    throw checkError
  }

  if (existingProfile) {
    throw new Error("Username already taken")
  }

  // Sign up the user with phone
  const {data: authData, error: authError} = await supabase.auth.signUp({
    phone,
    password,
    options: {
      data: {
        username,
      },
    },
  })

  if (authError) throw authError

  // Create profile entry
  if (authData.user) {
    const {error: profileError} = await supabase.from("profiles").insert({
      id: authData.user.id,
      username,
      phone,
    })

    if (profileError) {
      // If profile creation fails, the unique constraint will catch duplicates (409)
      if (profileError.code === "23505") {
        throw new Error("Username already taken")
      }
      throw profileError
    }
  }

  return authData
}

/**
 * Sign in with Google OAuth
 * @returns {Promise<Object>} Authentication response
 */
export async function signInWithGoogle() {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    },
  })

  if (error) throw error
  return data
}

/**
 * Sign in with email and password
 * @param {Object} params - Login parameters
 * @param {string} params.email - User email
 * @param {string} params.password - User password
 * @returns {Promise<Object>} User data and session
 */
export async function signInWithEmail({email, password}) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) throw error
  return data
}

/**
 * Sign in with phone and password
 * @param {Object} params - Login parameters
 * @param {string} params.phone - User phone number
 * @param {string} params.password - User password
 * @returns {Promise<Object>} User data and session
 */
export async function signInWithPhone({phone, password}) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.auth.signInWithPassword({
    phone,
    password,
  })

  if (error) throw error
  return data
}

/**
 * Sign out the current user
 * @returns {Promise<void>}
 */
export async function signOut() {
  if (!supabase) throw new Error("Supabase not configured")

  const {error} = await supabase.auth.signOut()
  if (error) throw error
}

/**
 * Clear all cached sessions (for development/testing)
 * @returns {Promise<void>}
 */
export async function clearAllSessions() {
  if (!supabase) throw new Error("Supabase not configured")

  // Sign out from Supabase
  await supabase.auth.signOut()

  // Clear local storage
  localStorage.clear()

  // Reload page to ensure clean state
  window.location.reload()
}

/**
 * Get the current user session
 * @returns {Promise<Object|null>} Current session or null
 */
export async function getCurrentUser() {
  if (!supabase) throw new Error("Supabase not configured")

  try {
    const {
      data: {session},
      error,
    } = await Promise.race([
      supabase.auth.getSession(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("getSession timeout")), 2000)),
    ])

    if (error) throw error
    return session?.user || null
  } catch (error) {
    console.error("getCurrentUser error:", error)
    return null
  }
}

/**
 * Get user profile by user ID
 * @param {string} [userId] - User ID (optional, defaults to current user)
 * @returns {Promise<Object|null>} User profile data or null
 */
export async function getUserProfile(userId) {
  if (!supabase) throw new Error("Supabase not configured")

  try {
    // If no userId provided, get current user
    let targetUserId = userId
    if (!targetUserId) {
      const currentUser = await getCurrentUser()
      if (!currentUser) return null
      targetUserId = currentUser.id
    }

    const {data, error} = await Promise.race([
      supabase.from("profiles").select("*").eq("id", targetUserId).maybeSingle(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("getUserProfile timeout")), 2000)),
    ])

    if (error) throw error
    return data
  } catch (error) {
    console.error("getUserProfile error:", error)
    return null
  }
}

/**
 * Update user profile
 * @param {string} userId - User ID
 * @param {Object} updates - Profile updates
 * @returns {Promise<Object>} Updated profile data
 */
export async function updateUserProfile(userId, updates) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.from("profiles").update(updates).eq("id", userId).select().single()

  if (error) throw error
  return data
}

// ============================================
// Organization Management Functions
// ============================================

/**
 * Create a new organization
 * @param {Object} params - Organization parameters
 * @param {string} params.name - Organization name
 * @param {string} params.slug - Organization slug (unique)
 * @param {string} [params.description] - Organization description
 * @param {string} [params.websiteUrl] - Organization website URL
 * @param {string} [params.planType='free'] - Plan type (free/pro/enterprise)
 * @returns {Promise<Object>} Created organization data
 */
export async function createOrganization({
  name,
  slug,
  description = null,
  websiteUrl = null,
  planType = "free",
}) {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  if (!currentUser) throw new Error("Must be logged in to create organization")

  const planLimits = {
    free: {
      max_surveys: 10,
      max_responses_per_survey: 100,
      max_members: 3,
      features: ["basic_analytics", "survey_sharing"],
    },
    pro: {
      max_surveys: 100,
      max_responses_per_survey: 1000,
      max_members: 25,
      features: ["basic_analytics", "advanced_analytics", "survey_sharing", "csv_export", "custom_branding"],
    },
    enterprise: {
      max_surveys: -1, // unlimited
      max_responses_per_survey: -1, // unlimited
      max_members: -1, // unlimited
      features: [
        "basic_analytics",
        "advanced_analytics",
        "survey_sharing",
        "csv_export",
        "custom_branding",
        "sso",
        "audit_logs",
        "priority_support",
      ],
    },
  }

  // Create organization
  const {data: orgData, error: orgError} = await supabase
    .from("organizations")
    .insert({
      name,
      slug,
      description,
      website_url: websiteUrl,
      plan_type: planType,
      plan_limits: planLimits[planType] || planLimits.free,
    })
    .select()
    .single()

  if (orgError) {
    if (orgError.code === "23505") {
      throw new Error("Organization slug already taken")
    }
    throw orgError
  }

  // Add creator as owner
  const {error: roleError} = await supabase.from("user_roles").insert({
    user_id: currentUser.id,
    organization_id: orgData.id,
    role: "owner",
    permissions: {
      survey_create: true,
      survey_edit: true,
      survey_delete: true,
      survey_view: true,
      org_invite_users: true,
      org_manage_members: true,
      org_manage_settings: true,
      org_manage_billing: true,
    },
    status: "active",
  })

  if (roleError) throw roleError

  return orgData
}

/**
 * Get organizations for current user
 * @returns {Promise<Array>} User's organizations
 */
export async function getUserOrganizations() {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  if (!currentUser) return []

  const {data, error} = await supabase.from("v_user_organizations").select("*").eq("user_id", currentUser.id)

  if (error) throw error
  return data || []
}

/**
 * Get organization details by ID
 * @param {string} organizationId - Organization ID
 * @returns {Promise<Object>} Organization data
 */
export async function getOrganization(organizationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.from("organizations").select("*").eq("id", organizationId).single()

  if (error) throw error
  return data
}

/**
 * Update organization details
 * @param {string} organizationId - Organization ID
 * @param {Object} updates - Organization updates
 * @returns {Promise<Object>} Updated organization data
 */
export async function updateOrganization(organizationId, updates) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase
    .from("organizations")
    .update(updates)
    .eq("id", organizationId)
    .select()
    .single()

  if (error) throw error
  return data
}

/**
 * Delete organization (owner only)
 * @param {string} organizationId - Organization ID
 * @returns {Promise<void>}
 */
export async function deleteOrganization(organizationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {error} = await supabase.from("organizations").delete().eq("id", organizationId)

  if (error) throw error
}

/**
 * Get organization members
 * @param {string} organizationId - Organization ID
 * @returns {Promise<Array>} Organization members
 */
export async function getOrganizationMembers(organizationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase
    .from("v_organization_members")
    .select("*")
    .eq("organization_id", organizationId)
    .order("role", {ascending: false})
    .order("joined_at", {ascending: true})

  if (error) throw error
  return data || []
}

/**
 * Invite user to organization
 * @param {Object} params - Invitation parameters
 * @param {string} params.organizationId - Organization ID
 * @param {string} params.email - Invitee email
 * @param {string} [params.role='member'] - Role to assign
 * @returns {Promise<Object>} Invitation data
 */
export async function inviteUserToOrganization({organizationId, email, role = "member"}) {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  if (!currentUser) throw new Error("Must be logged in to send invitations")

  // Generate unique invitation token
  const invitationToken = crypto.randomUUID()

  const {data, error} = await supabase
    .from("organization_invitations")
    .insert({
      organization_id: organizationId,
      email,
      role,
      invited_by: currentUser.id,
      invitation_token: invitationToken,
    })
    .select()
    .single()

  if (error) {
    if (error.code === "23505") {
      throw new Error("User already invited to this organization")
    }
    throw error
  }

  return data
}

/**
 * Accept organization invitation
 * @param {string} invitationToken - Invitation token
 * @returns {Promise<Object>} User role data
 */
export async function acceptOrganizationInvitation(invitationToken) {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  if (!currentUser) throw new Error("Must be logged in to accept invitation")

  // Get invitation details
  const {data: invitation, error: inviteError} = await supabase
    .from("organization_invitations")
    .select("*")
    .eq("invitation_token", invitationToken)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .single()

  if (inviteError) {
    if (inviteError.code === "PGRST116") {
      throw new Error("Invalid or expired invitation")
    }
    throw inviteError
  }

  // Check if user's email matches invitation
  if (invitation.email !== currentUser.email) {
    throw new Error("Invitation email does not match your account email")
  }

  // Get default permissions for role
  const {data: permissionsData, error: permError} = await supabase.rpc("get_default_permissions", {
    role_name: invitation.role,
  })

  if (permError) throw permError

  // Create user role
  const {data: userRole, error: roleError} = await supabase
    .from("user_roles")
    .insert({
      user_id: currentUser.id,
      organization_id: invitation.organization_id,
      role: invitation.role,
      permissions: permissionsData || {},
      invited_by: invitation.invited_by,
      invited_at: invitation.created_at,
      status: "active",
    })
    .select()
    .single()

  if (roleError) {
    if (roleError.code === "23505") {
      throw new Error("You are already a member of this organization")
    }
    throw roleError
  }

  // Mark invitation as accepted
  await supabase
    .from("organization_invitations")
    .update({
      status: "accepted",
      accepted_at: new Date().toISOString(),
      accepted_by: currentUser.id,
    })
    .eq("invitation_token", invitationToken)

  return userRole
}

/**
 * Update user role in organization
 * @param {string} userRoleId - User role ID
 * @param {Object} updates - Role updates (role, permissions, status)
 * @returns {Promise<Object>} Updated user role data
 */
export async function updateUserRole(userRoleId, updates) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase
    .from("user_roles")
    .update(updates)
    .eq("id", userRoleId)
    .select()
    .single()

  if (error) throw error
  return data
}

/**
 * Remove user from organization
 * @param {string} userRoleId - User role ID
 * @returns {Promise<void>}
 */
export async function removeUserFromOrganization(userRoleId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {error} = await supabase.from("user_roles").delete().eq("id", userRoleId)

  if (error) throw error
}

/**
 * Check if user has specific permission in organization
 * @param {string} organizationId - Organization ID
 * @param {string} permission - Permission name
 * @returns {Promise<boolean>} Whether user has permission
 */
export async function checkUserPermission(organizationId, permission) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.rpc("user_has_org_permission", {
    organization_uuid: organizationId,
    permission_name: permission,
  })

  if (error) throw error
  return data || false
}

/**
 * Get user's role in organization
 * @param {string} organizationId - Organization ID
 * @returns {Promise<string>} User's role ('none' if not a member)
 */
export async function getUserOrgRole(organizationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase.rpc("get_user_org_role", {
    organization_uuid: organizationId,
  })

  if (error) throw error
  return data || "none"
}

/**
 * Get organization invitations (admin/owner only)
 * @param {string} organizationId - Organization ID
 * @returns {Promise<Array>} Pending invitations
 */
export async function getOrganizationInvitations(organizationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase
    .from("organization_invitations")
    .select("*")
    .eq("organization_id", organizationId)
    .order("created_at", {ascending: false})

  if (error) throw error
  return data || []
}

/**
 * Cancel organization invitation
 * @param {string} invitationId - Invitation ID
 * @returns {Promise<void>}
 */
export async function cancelOrganizationInvitation(invitationId) {
  if (!supabase) throw new Error("Supabase not configured")

  const {error} = await supabase
    .from("organization_invitations")
    .update({status: "revoked"})
    .eq("id", invitationId)

  if (error) throw error
}

// ============================================
// Enhanced Survey Functions with Organizations
// ============================================

/**
 * Create survey with organization support
 * @param {Object} params - Survey creation parameters
 * @param {string} params.title - Survey title
 * @param {Object} params.json - SurveyJS definition
 * @param {string} [params.status='draft'] - Survey status
 * @param {string} [params.organizationId] - Organization ID (optional)
 * @param {string} [params.visibility='private'] - Survey visibility
 * @returns {Promise<string>} Created survey ID
 */
export async function createSurveyWithOrg({
  title,
  json,
  status = "draft",
  organizationId = null,
  visibility = "private",
}) {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  let surveyId
  let lastErr

  // Generate slug attempts
  for (let i = 0; i < 10; i++) {
    const attempt = generateSlug(title, i)
    const payload = {
      title,
      definition: json,
      status,
      slug: attempt.slug,
      owner_id: currentUser?.id || null,
      organization_id: organizationId,
      visibility,
    }

    const {data, error} = await supabase.from("surveys").insert(payload).select("id").single()

    if (!error && data?.id) {
      surveyId = data.id
      lastErr = null
      break
    }

    if (error?.code !== "23505") {
      lastErr = error
      break
    }
    lastErr = error
  }

  if (!surveyId) throw lastErr || new Error("Failed to create survey")

  // Sync questions snapshot for analytics
  const questions = extractQuestionsFromSurvey(json).map((q) => ({...q, survey_id: surveyId}))
  if (questions.length) {
    await supabase.from("survey_questions").upsert(questions, {onConflict: "survey_id,question_name"})
  }

  return surveyId
}

/**
 * Get surveys accessible to user (personal + organization)
 * @param {Object} [options] - Query options
 * @param {string} [options.organizationId] - Filter by organization
 * @param {string} [options.status] - Filter by status
 * @returns {Promise<Array>} Accessible surveys
 */
export async function getAccessibleSurveys({organizationId = null, status = null} = {}) {
  if (!supabase) throw new Error("Supabase not configured")

  const currentUser = await getCurrentUser()
  let query = supabase
    .from("surveys")
    .select("id, title, slug, status, visibility, organization_id, created_at, updated_at")

  // Filter by organization if specified
  if (organizationId) {
    query = query.eq("organization_id", organizationId)
  }

  // Filter by status if specified
  if (status) {
    query = query.eq("status", status)
  }

  const {data, error} = await query.order("updated_at", {ascending: false})

  if (error) throw error
  return data || []
}

/**
 * Check if user can access/modify survey
 * @param {string} surveyId - Survey ID
 * @param {string} [action='view'] - Action to check (view, edit, delete)
 * @returns {Promise<boolean>} Whether user has access
 */
export async function checkSurveyAccess(surveyId, action = "view") {
  if (!supabase) throw new Error("Supabase not configured")

  const {data, error} = await supabase
    .from("surveys")
    .select("owner_id, organization_id, visibility, status")
    .eq("id", surveyId)
    .single()

  if (error) return false

  const currentUser = await getCurrentUser()
  if (!currentUser) {
    // Anonymous users can only view published public surveys
    return action === "view" && data.status === "published" && data.visibility === "public"
  }

  // Survey owner has full access
  if (data.owner_id === currentUser.id) return true

  // Organization surveys - check permissions
  if (data.organization_id) {
    const permissionMap = {
      view: "survey_view",
      edit: "survey_edit",
      delete: "survey_delete",
    }

    const permission = permissionMap[action]
    if (permission) {
      return await checkUserPermission(data.organization_id, permission)
    }
  }

  // Public surveys can be viewed by anyone
  if (action === "view" && data.status === "published" && data.visibility === "public") {
    return true
  }

  return false
}

// ============================================
// Plan Enforcement Functions
// ============================================

/**
 * Check if organization has reached plan limits
 * @param {string} organizationId - Organization ID
 * @param {string} resource - Resource type (surveys, members, responses)
 * @returns {Promise<Object>} Limit check result
 */
export async function checkPlanLimits(organizationId, resource) {
  if (!supabase) throw new Error("Supabase not configured")

  const org = await getOrganization(organizationId)
  const limits = org.plan_limits

  let current = 0
  const limit = limits[`max_${resource}`] || 0

  switch (resource) {
    case "surveys":
      const {count: surveyCount} = await supabase
        .from("surveys")
        .select("id", {count: "exact", head: true})
        .eq("organization_id", organizationId)
      current = surveyCount || 0
      break

    case "members":
      const {count: memberCount} = await supabase
        .from("user_roles")
        .select("id", {count: "exact", head: true})
        .eq("organization_id", organizationId)
        .eq("status", "active")
      current = memberCount || 0
      break

    case "responses_per_survey":
      // This would need to be checked per survey
      return {current: 0, limit, canAdd: true, isUnlimited: limit === -1}
  }

  const isUnlimited = limit === -1
  const canAdd = isUnlimited || current < limit

  return {
    current,
    limit: isUnlimited ? "unlimited" : limit,
    canAdd,
    isUnlimited,
  }
}

/**
 * Check if organization has access to feature
 * @param {string} organizationId - Organization ID
 * @param {string} feature - Feature name
 * @returns {Promise<boolean>} Whether organization has access
 */
export async function checkFeatureAccess(organizationId, feature) {
  if (!supabase) throw new Error("Supabase not configured")

  const org = await getOrganization(organizationId)
  const features = org.plan_limits?.features || []

  return features.includes(feature)
}
