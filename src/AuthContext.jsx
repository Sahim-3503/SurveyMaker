/**
 * Authentication Context Provider
 * Manages user session state across the application
 */

import React, {createContext, useContext, useState, useEffect} from "react"
import {supabase, getUserOrganizations} from "./supabaseClient"

const AuthContext = createContext({
  user: null,
  profile: null,
  organizations: [],
  currentOrg: null,
  userRole: null,
  loading: true,
  isNewSignup: false,
  signOut: () => {},
  setCurrentOrg: () => {},
  refreshOrganizations: () => {},
  hasPermission: () => false,
  checkFeatureAccess: () => false,
})

export const useAuth = () => useContext(AuthContext)

export function AuthProvider({children}) {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [organizations, setOrganizations] = useState([])
  const [currentOrg, setCurrentOrg] = useState(null)
  const [userRole, setUserRole] = useState(null)
  const [loading, setLoading] = useState(true)
  const [isNewSignup, setIsNewSignup] = useState(false)

  useEffect(() => {
    if (!supabase) {
      console.error("[Auth] Supabase not configured")
      setLoading(false)
      return
    }

    // Get initial session
    supabase.auth.getSession().then(({data: {session}}) => {
      console.log("[Auth] Initial session:", session ? "Found" : "None")
      setUser(session?.user ?? null)

      // Fetch profile if user exists
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setLoading(false)
      }
    })

    // Listen for auth changes
    const {
      data: {subscription},
    } = supabase.auth.onAuthStateChange((_event, session) => {
      console.log("[Auth] Auth state changed:", _event)
      setUser(session?.user ?? null)

      // Mark as new signup if this is a SIGNED_IN event
      if (_event === "SIGNED_IN" && session?.user) {
        // Check if user metadata has a sign_up timestamp from recent signup
        const userCreatedAt = new Date(session.user.created_at)
        const now = new Date()
        const minutesSinceCreation = (now - userCreatedAt) / 1000 / 60

        if (minutesSinceCreation < 2) {
          setIsNewSignup(true)
          // Clear the new signup flag after 5 minutes
          setTimeout(() => setIsNewSignup(false), 5 * 60 * 1000)
        }
      }

      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setProfile(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  // Fetch user organizations
  const fetchOrganizations = async () => {
    try {
      console.log("[Auth] Fetching organizations")
      const orgs = await getUserOrganizations()
      console.log("[Auth] Organizations loaded:", orgs)
      setOrganizations(orgs)

      // Set current org from localStorage or first organization
      const savedOrgId = localStorage.getItem("currentOrganizationId")
      const savedOrg = orgs.find((org) => org.organization_id === savedOrgId)

      if (savedOrg) {
        setCurrentOrg(savedOrg)
        setUserRole(savedOrg.role)
      } else if (orgs.length > 0) {
        setCurrentOrg(orgs[0])
        setUserRole(orgs[0].role)
        localStorage.setItem("currentOrganizationId", orgs[0].organization_id)
      } else {
        setCurrentOrg(null)
        setUserRole(null)
        localStorage.removeItem("currentOrganizationId")
      }
    } catch (error) {
      console.error("[Auth] Organizations fetch error:", error)
      setOrganizations([])
      setCurrentOrg(null)
      setUserRole(null)
    }
  }

  const fetchProfile = async (userId) => {
    try {
      // Try to fetch from user_profiles table (new structure)
      let {data, error} = await supabase.from("user_profiles").select("*").eq("id", userId).maybeSingle()

      // Fallback to profiles table (old structure) if user_profiles doesn't exist
      if (error && error.code === "42P01") {
        const {data: profileData, error: profileError} = await supabase
          .from("profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle()
        data = profileData
        error = profileError
      }

      if (error) {
        console.error("[Auth] Profile fetch error:", error)
        setProfile(null)
      } else if (!data) {
        console.warn("[Auth] No profile found - creating one")
        // Create a profile instead of signing out
        try {
          const newProfile = {
            id: userId,
            username: user?.email?.split("@")[0] || "user",
            full_name: user?.user_metadata?.name || user?.email?.split("@")[0] || "User",
            subscription_tier: "free",
          }

          const {data: createdProfile, error: createError} = await supabase
            .from("user_profiles")
            .insert([newProfile])
            .select()
            .single()

          if (createError) {
            console.error("[Auth] Failed to create profile:", createError)
            setProfile(null)
          } else {
            console.log("[Auth] Profile created:", createdProfile.username)
            setProfile(createdProfile)
            await fetchOrganizations()
          }
        } catch (createErr) {
          console.error("[Auth] Profile creation exception:", createErr)
          setProfile(null)
        }
      } else {
        console.log("[Auth] Profile loaded:", data.username || data.email)
        setProfile(data)

        // Fetch user organizations
        await fetchOrganizations()
      }
    } catch (err) {
      console.error("[Auth] Profile fetch exception:", err)
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  const handleSignOut = async () => {
    try {
      console.log("[Auth] Signing out...")
      await supabase.auth.signOut()
      console.log("[Auth] Sign out successful")
      setUser(null)
      setProfile(null)
      setOrganizations([])
      setCurrentOrg(null)
      setUserRole(null)
      localStorage.removeItem("currentOrganizationId")
    } catch (error) {
      console.error("[Auth] Error signing out:", error)
      // Force sign out locally even if API fails
      setUser(null)
      setProfile(null)
      setOrganizations([])
      setCurrentOrg(null)
      setUserRole(null)
      localStorage.clear()
    }
  }

  // Switch current organization
  const handleSetCurrentOrg = (org) => {
    setCurrentOrg(org)
    setUserRole(org?.role || null)
    if (org) {
      localStorage.setItem("currentOrganizationId", org.organization_id)
    } else {
      localStorage.removeItem("currentOrganizationId")
    }
  }

  // Refresh organizations (useful after creating/joining new org)
  const refreshOrganizations = async () => {
    if (user) {
      await fetchOrganizations()
    }
  }

  // Check if user has specific permission in current organization
  const hasPermission = (permission) => {
    if (!currentOrg || !currentOrg.permissions) return false

    // Owner and admin roles have all permissions
    if (currentOrg.role === "owner" || currentOrg.role === "admin") {
      return true
    }

    return currentOrg.permissions[permission] === true
  }

  // Check if current organization has access to feature
  const checkFeatureAccess = (feature) => {
    if (!currentOrg || !currentOrg.plan_limits) return false

    const features = currentOrg.plan_limits.features || []
    return features.includes(feature)
  }

  const value = {
    user,
    profile,
    organizations,
    currentOrg,
    userRole,
    loading,
    isNewSignup,
    signOut: handleSignOut,
    setCurrentOrg: handleSetCurrentOrg,
    refreshOrganizations,
    hasPermission,
    checkFeatureAccess,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
