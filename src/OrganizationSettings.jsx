/**
 * Organization Settings Component
 * Handles organization management, member invitations, and role assignments
 */

import React, {useState, useEffect} from "react"
import {useAuth} from "./AuthContext"
import {
  getOrganization,
  getOrganizationMembers,
  getOrganizationInvitations,
  inviteUserToOrganization,
  updateUserRole,
  removeUserFromOrganization,
  cancelOrganizationInvitation,
  updateOrganization,
  checkPlanLimits,
} from "./supabaseClient"

function OrganizationSettings() {
  const {currentOrg, hasPermission, refreshOrganizations} = useAuth()
  const [activeTab, setActiveTab] = useState("overview")
  const [organization, setOrganization] = useState(null)
  const [members, setMembers] = useState([])
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  // Form states
  const [inviteForm, setInviteForm] = useState({
    email: "",
    role: "member",
    loading: false,
  })

  const [orgForm, setOrgForm] = useState({
    name: "",
    description: "",
    website_url: "",
  })

  useEffect(() => {
    if (currentOrg) {
      loadOrganizationData()
    }
  }, [currentOrg])

  const loadOrganizationData = async () => {
    if (!currentOrg) return

    try {
      setLoading(true)
      setError("")

      // Load organization details
      const orgData = await getOrganization(currentOrg.organization_id)
      setOrganization(orgData)
      setOrgForm({
        name: orgData.name || "",
        description: orgData.description || "",
        website_url: orgData.website_url || "",
      })

      // Load members and invitations if user has permission
      if (hasPermission("org_manage_members")) {
        const [membersData, invitationsData] = await Promise.all([
          getOrganizationMembers(currentOrg.organization_id),
          getOrganizationInvitations(currentOrg.organization_id),
        ])
        setMembers(membersData)
        setInvitations(invitationsData)
      }
    } catch (err) {
      console.error("Failed to load organization data:", err)
      setError("Failed to load organization data")
    } finally {
      setLoading(false)
    }
  }

  const handleInviteUser = async (e) => {
    e.preventDefault()
    if (!hasPermission("org_invite_users")) {
      setError("You do not have permission to invite users")
      return
    }

    try {
      setInviteForm((prev) => ({...prev, loading: true}))
      setError("")

      // Check member limits
      const memberLimits = await checkPlanLimits(currentOrg.organization_id, "members")
      if (!memberLimits.canAdd) {
        setError(
          `Member limit reached. Your ${currentOrg.plan_type} plan allows up to ${memberLimits.limit} members.`
        )
        return
      }

      await inviteUserToOrganization({
        organizationId: currentOrg.organization_id,
        email: inviteForm.email,
        role: inviteForm.role,
      })

      setSuccess("Invitation sent successfully!")
      setInviteForm({email: "", role: "member", loading: false})
      await loadOrganizationData() // Refresh data
    } catch (err) {
      console.error("Failed to invite user:", err)
      setError(err.message || "Failed to send invitation")
    } finally {
      setInviteForm((prev) => ({...prev, loading: false}))
    }
  }

  const handleUpdateRole = async (userRoleId, newRole) => {
    if (!hasPermission("org_manage_members")) {
      setError("You do not have permission to manage members")
      return
    }

    try {
      setError("")
      await updateUserRole(userRoleId, {role: newRole})
      setSuccess("Role updated successfully!")
      await loadOrganizationData()
    } catch (err) {
      console.error("Failed to update role:", err)
      setError(err.message || "Failed to update role")
    }
  }

  const handleRemoveMember = async (userRoleId, memberName) => {
    if (!hasPermission("org_manage_members")) {
      setError("You do not have permission to manage members")
      return
    }

    if (!confirm(`Are you sure you want to remove ${memberName} from the organization?`)) {
      return
    }

    try {
      setError("")
      await removeUserFromOrganization(userRoleId)
      setSuccess("Member removed successfully!")
      await loadOrganizationData()
    } catch (err) {
      console.error("Failed to remove member:", err)
      setError(err.message || "Failed to remove member")
    }
  }

  const handleCancelInvitation = async (invitationId) => {
    if (!hasPermission("org_manage_members")) {
      setError("You do not have permission to manage invitations")
      return
    }

    try {
      setError("")
      await cancelOrganizationInvitation(invitationId)
      setSuccess("Invitation cancelled successfully!")
      await loadOrganizationData()
    } catch (err) {
      console.error("Failed to cancel invitation:", err)
      setError(err.message || "Failed to cancel invitation")
    }
  }

  const handleUpdateOrganization = async (e) => {
    e.preventDefault()
    if (!hasPermission("org_manage_settings")) {
      setError("You do not have permission to manage organization settings")
      return
    }

    try {
      setError("")
      await updateOrganization(currentOrg.organization_id, {
        name: orgForm.name,
        description: orgForm.description || null,
        website_url: orgForm.website_url || null,
      })
      setSuccess("Organization updated successfully!")
      await refreshOrganizations()
      await loadOrganizationData()
    } catch (err) {
      console.error("Failed to update organization:", err)
      setError(err.message || "Failed to update organization")
    }
  }

  const getRoleBadgeColor = (role) => {
    const colors = {
      owner: "#dc3545",
      admin: "#fd7e14",
      editor: "#0d6efd",
      viewer: "#6c757d",
      member: "#198754",
    }
    return colors[role] || colors.member
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  if (!currentOrg) {
    return (
      <div className="org-settings">
        <div className="no-org">
          <h2>No Organization Selected</h2>
          <p>Please select an organization from your profile to manage settings.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="org-settings">
        <div className="loading">Loading organization settings...</div>
      </div>
    )
  }

  return (
    <div className="org-settings">
      <div className="org-header">
        <h1>{organization?.name || "Organization Settings"}</h1>
        <div className="plan-info">
          <span className={`plan-badge plan-${currentOrg.plan_type}`}>
            {currentOrg.plan_type.toUpperCase()}
          </span>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      <div className="org-tabs">
        <button className={activeTab === "overview" ? "active" : ""} onClick={() => setActiveTab("overview")}>
          Overview
        </button>
        {hasPermission("org_manage_members") && (
          <button className={activeTab === "members" ? "active" : ""} onClick={() => setActiveTab("members")}>
            Members ({members.length})
          </button>
        )}
        {hasPermission("org_manage_settings") && (
          <button
            className={activeTab === "settings" ? "active" : ""}
            onClick={() => setActiveTab("settings")}>
            Settings
          </button>
        )}
      </div>

      <div className="tab-content">
        {activeTab === "overview" && (
          <div className="overview-tab">
            <div className="org-stats">
              <div className="stat-card">
                <h3>Plan</h3>
                <p className={`plan-name plan-${currentOrg.plan_type}`}>
                  {currentOrg.plan_type.toUpperCase()}
                </p>
              </div>
              <div className="stat-card">
                <h3>Members</h3>
                <p>
                  {members.length} /{" "}
                  {currentOrg.plan_limits?.max_members === -1 ? "∞" : currentOrg.plan_limits?.max_members}
                </p>
              </div>
              <div className="stat-card">
                <h3>Surveys</h3>
                <p>View in Dashboard</p>
              </div>
            </div>

            <div className="org-info">
              <h3>Organization Information</h3>
              <div className="info-grid">
                <div>
                  <strong>Name:</strong> {organization?.name}
                </div>
                <div>
                  <strong>Created:</strong> {formatDate(organization?.created_at)}
                </div>
                {organization?.description && (
                  <div>
                    <strong>Description:</strong> {organization.description}
                  </div>
                )}
                {organization?.website_url && (
                  <div>
                    <strong>Website:</strong>
                    <a href={organization.website_url} target="_blank" rel="noopener noreferrer">
                      {organization.website_url}
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "members" && hasPermission("org_manage_members") && (
          <div className="members-tab">
            <div className="invite-section">
              <h3>Invite New Member</h3>
              <form onSubmit={handleInviteUser} className="invite-form">
                <div className="form-group">
                  <input
                    type="email"
                    placeholder="Email address"
                    value={inviteForm.email}
                    onChange={(e) => setInviteForm((prev) => ({...prev, email: e.target.value}))}
                    required
                  />
                  <select
                    value={inviteForm.role}
                    onChange={(e) => setInviteForm((prev) => ({...prev, role: e.target.value}))}>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                    <option value="editor">Editor</option>
                    {currentOrg.role === "owner" && <option value="admin">Admin</option>}
                  </select>
                  <button type="submit" disabled={inviteForm.loading}>
                    {inviteForm.loading ? "Sending..." : "Send Invite"}
                  </button>
                </div>
              </form>
            </div>

            <div className="members-section">
              <h3>Current Members</h3>
              <div className="members-list">
                {members.map((member) => (
                  <div key={member.user_role_id} className="member-item">
                    <div className="member-info">
                      <div className="member-name">
                        {member.first_name} {member.last_name}{" "}
                        {!member.first_name && !member.last_name && member.email}
                      </div>
                      <div className="member-email">{member.email}</div>
                      <div className="member-meta">Joined {formatDate(member.joined_at)}</div>
                    </div>
                    <div className="member-role">
                      <span className="role-badge" style={{backgroundColor: getRoleBadgeColor(member.role)}}>
                        {member.role}
                      </span>
                    </div>
                    {member.role !== "owner" && currentOrg.role === "owner" && (
                      <div className="member-actions">
                        <select
                          value={member.role}
                          onChange={(e) => handleUpdateRole(member.user_role_id, e.target.value)}>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          className="remove-btn"
                          onClick={() =>
                            handleRemoveMember(
                              member.user_role_id,
                              member.first_name && member.last_name
                                ? `${member.first_name} ${member.last_name}`
                                : member.email
                            )
                          }>
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {invitations.length > 0 && (
              <div className="invitations-section">
                <h3>Pending Invitations</h3>
                <div className="invitations-list">
                  {invitations
                    .filter((inv) => inv.status === "pending")
                    .map((invitation) => (
                      <div key={invitation.id} className="invitation-item">
                        <div className="invitation-info">
                          <div className="invitation-email">{invitation.email}</div>
                          <div className="invitation-meta">
                            Role: {invitation.role} • Invited {formatDate(invitation.created_at)}
                          </div>
                        </div>
                        <button className="cancel-btn" onClick={() => handleCancelInvitation(invitation.id)}>
                          Cancel
                        </button>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "settings" && hasPermission("org_manage_settings") && (
          <div className="settings-tab">
            <h3>Organization Settings</h3>
            <form onSubmit={handleUpdateOrganization} className="settings-form">
              <div className="form-group">
                <label>Organization Name</label>
                <input
                  type="text"
                  value={orgForm.name}
                  onChange={(e) => setOrgForm((prev) => ({...prev, name: e.target.value}))}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  value={orgForm.description}
                  onChange={(e) => setOrgForm((prev) => ({...prev, description: e.target.value}))}
                  rows={3}
                  placeholder="Optional description of your organization"
                />
              </div>
              <div className="form-group">
                <label>Website URL</label>
                <input
                  type="url"
                  value={orgForm.website_url}
                  onChange={(e) => setOrgForm((prev) => ({...prev, website_url: e.target.value}))}
                  placeholder="https://example.com"
                />
              </div>
              <button type="submit" className="save-btn">
                Save Changes
              </button>
            </form>
          </div>
        )}
      </div>

      <style>{`
        .org-settings {
          max-width: 1000px;
          margin: 0 auto;
          padding: 2rem;
        }

        .org-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 2rem;
          padding-bottom: 1rem;
          border-bottom: 2px solid #eee;
        }

        .org-header h1 {
          margin: 0;
          color: #333;
        }

        .plan-badge {
          padding: 0.25rem 0.75rem;
          border-radius: 4px;
          font-size: 0.75rem;
          font-weight: bold;
          color: white;
        }

        .plan-free {
          background-color: #6c757d;
        }
        .plan-pro {
          background-color: #0d6efd;
        }
        .plan-enterprise {
          background-color: #198754;
        }

        .error-message {
          background-color: #f8d7da;
          color: #721c24;
          padding: 0.75rem;
          border-radius: 4px;
          margin-bottom: 1rem;
        }

        .success-message {
          background-color: #d1edff;
          color: #0c5460;
          padding: 0.75rem;
          border-radius: 4px;
          margin-bottom: 1rem;
        }

        .org-tabs {
          display: flex;
          border-bottom: 2px solid #eee;
          margin-bottom: 2rem;
        }

        .org-tabs button {
          padding: 0.75rem 1.5rem;
          border: none;
          background: none;
          cursor: pointer;
          font-size: 1rem;
          border-bottom: 3px solid transparent;
          transition: all 0.2s;
          color: #495057;
          font-weight: 500;
        }

        .org-tabs button:hover {
          background-color: #f8f9fa;
          color: #212529;
        }

        .org-tabs button.active {
          border-bottom-color: #0d6efd;
          color: #0d6efd;
          font-weight: bold;
        }

        .org-stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
          margin-bottom: 2rem;
        }

        .stat-card {
          background: #f8f9fa;
          padding: 1.5rem;
          border-radius: 8px;
          text-align: center;
        }

        .stat-card h3 {
          margin: 0 0 0.5rem 0;
          color: #6c757d;
          font-size: 0.9rem;
          text-transform: uppercase;
        }

        .stat-card p {
          margin: 0;
          font-size: 1.5rem;
          font-weight: bold;
          color: #333;
        }

        .plan-name {
          font-size: 1.2rem !important;
        }

        .org-info {
          background: white;
          border: 1px solid #dee2e6;
          border-radius: 8px;
          padding: 1.5rem;
        }

        .org-info h3 {
          margin: 0 0 1rem 0;
          color: #333;
        }

        .info-grid {
          display: grid;
          gap: 0.75rem;
        }

        .info-grid div {
          padding: 0.5rem 0;
          border-bottom: 1px solid #f8f9fa;
        }

        .info-grid a {
          color: #0d6efd;
          text-decoration: none;
          margin-left: 0.5rem;
        }

        .invite-section {
          background: white;
          border: 1px solid #dee2e6;
          border-radius: 8px;
          padding: 1.5rem;
          margin-bottom: 2rem;
        }

        .invite-form .form-group {
          display: flex;
          gap: 1rem;
          align-items: center;
        }

        .invite-form input,
        .invite-form select {
          padding: 0.5rem;
          border: 1px solid #dee2e6;
          border-radius: 4px;
          font-size: 1rem;
        }

        .invite-form input {
          flex: 2;
        }

        .invite-form select {
          flex: 1;
        }

        .invite-form button {
          padding: 0.5rem 1rem;
          background-color: #0d6efd;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 1rem;
        }

        .invite-form button:disabled {
          background-color: #6c757d;
          cursor: not-allowed;
        }

        .members-section,
        .invitations-section {
          background: white;
          border: 1px solid #dee2e6;
          border-radius: 8px;
          padding: 1.5rem;
          margin-bottom: 2rem;
        }

        .member-item,
        .invitation-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem;
          border-bottom: 1px solid #f8f9fa;
        }

        .member-item:last-child,
        .invitation-item:last-child {
          border-bottom: none;
        }

        .member-name,
        .invitation-email {
          font-weight: bold;
          color: #333;
        }

        .member-email,
        .invitation-meta {
          font-size: 0.9rem;
          color: #6c757d;
        }

        .member-meta {
          font-size: 0.8rem;
          color: #6c757d;
        }

        .role-badge {
          padding: 0.25rem 0.5rem;
          border-radius: 4px;
          font-size: 0.75rem;
          font-weight: bold;
          color: white;
        }

        .member-actions {
          display: flex;
          gap: 0.5rem;
          align-items: center;
        }

        .member-actions select {
          padding: 0.25rem;
          border: 1px solid #dee2e6;
          border-radius: 4px;
          font-size: 0.85rem;
        }

        .remove-btn,
        .cancel-btn {
          padding: 0.25rem 0.75rem;
          background-color: #dc3545;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 0.85rem;
        }

        .settings-form {
          background: white;
          border: 1px solid #dee2e6;
          border-radius: 8px;
          padding: 1.5rem;
        }

        .settings-form .form-group {
          margin-bottom: 1rem;
        }

        .settings-form label {
          display: block;
          margin-bottom: 0.5rem;
          font-weight: bold;
          color: #333;
        }

        .settings-form input,
        .settings-form textarea {
          width: 100%;
          padding: 0.5rem;
          border: 1px solid #dee2e6;
          border-radius: 4px;
          font-size: 1rem;
        }

        .save-btn {
          padding: 0.75rem 1.5rem;
          background-color: #198754;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 1rem;
        }

        .no-org {
          text-align: center;
          padding: 4rem 2rem;
          color: #6c757d;
        }

        .loading {
          text-align: center;
          padding: 2rem;
          color: #6c757d;
        }
      `}</style>
    </div>
  )
}

export default OrganizationSettings
