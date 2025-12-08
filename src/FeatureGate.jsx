/**
 * Feature Gate Component
 * Restricts access to features based on user plan and permissions
 */

import React from "react"
import {useAuth} from "./AuthContext"

/**
 * FeatureGate - Shows content based on plan access and permissions
 * @param {Object} props
 * @param {string} props.feature - Feature name to check access for
 * @param {string} [props.permission] - Permission name to check
 * @param {boolean} [props.requiresOrg=true] - Whether organization is required
 * @param {React.ReactNode} props.children - Content to show if access granted
 * @param {React.ReactNode} [props.fallback] - Content to show if access denied
 * @param {string} [props.upgradeMessage] - Custom upgrade message
 */
function FeatureGate({
  feature,
  permission = null,
  requiresOrg = true,
  children,
  fallback = null,
  upgradeMessage = null,
}) {
  const {currentOrg, hasPermission, checkFeatureAccess} = useAuth()

  // Check if organization is required but not available
  if (requiresOrg && !currentOrg) {
    return (
      fallback || (
        <div className="feature-gate-blocked">
          <div className="blocked-icon">🏢</div>
          <h3>Organization Required</h3>
          <p>
            This feature requires you to be part of an organization. Create or join an organization to access
            this feature.
          </p>
          <button className="upgrade-btn">Create Organization</button>
        </div>
      )
    )
  }

  // Check permission if specified
  if (permission && !hasPermission(permission)) {
    return (
      fallback || (
        <div className="feature-gate-blocked">
          <div className="blocked-icon">🔒</div>
          <h3>Permission Required</h3>
          <p>
            You don't have permission to access this feature. Contact your organization administrator for
            access.
          </p>
          <div className="required-permission">Required: {permission}</div>
        </div>
      )
    )
  }

  // Check feature access if specified
  if (feature && currentOrg && !checkFeatureAccess(feature)) {
    const planUpgrades = {
      free: "Pro",
      pro: "Enterprise",
    }

    const suggestedPlan = planUpgrades[currentOrg.plan_type] || "Enterprise"
    const message = upgradeMessage || `This feature is available in the ${suggestedPlan} plan.`

    return (
      fallback || (
        <div className="feature-gate-blocked">
          <div className="blocked-icon">⭐</div>
          <h3>Upgrade Required</h3>
          <p>{message}</p>
          <div className="current-plan">
            Current plan: <strong>{currentOrg.plan_type.toUpperCase()}</strong>
          </div>
          <button className="upgrade-btn">Upgrade to {suggestedPlan}</button>
        </div>
      )
    )
  }

  // Access granted - show children
  return <>{children}</>
}

/**
 * PlanBadge - Shows current plan with optional feature count
 */
function PlanBadge({showFeatures = false}) {
  const {currentOrg} = useAuth()

  if (!currentOrg) return null

  const planColors = {
    free: "#6c757d",
    pro: "#0d6efd",
    enterprise: "#198754",
  }

  const planFeatures = {
    free: ["Basic Analytics", "Survey Sharing"],
    pro: ["Advanced Analytics", "CSV Export", "Custom Branding"],
    enterprise: ["All Features", "SSO", "Priority Support"],
  }

  return (
    <div className="plan-badge-container">
      <div
        className="plan-badge"
        style={{backgroundColor: planColors[currentOrg.plan_type] || planColors.free}}>
        {currentOrg.plan_type.toUpperCase()}
      </div>
      {showFeatures && (
        <div className="plan-features">
          <div className="features-list">
            {planFeatures[currentOrg.plan_type]?.map((feature, index) => (
              <span key={index} className="feature-item">
                ✓ {feature}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export {FeatureGate, PlanBadge}
