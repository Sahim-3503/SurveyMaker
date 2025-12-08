/**
 * Dashboard Component - Analytics and Survey Management
 *
 * Provides interactive charts and visualizations for survey responses.
 * Supports multiple chart types with custom color palettes and animations.
 */

import React from "react"
import {Link, useSearchParams} from "react-router-dom"
import "./App.css"
import "./Dashboard.css"
import "survey-analytics/survey.analytics.css"
import Chart from "chart.js/auto" // Chart.js for custom charts
import {supabase, getSurvey, getCurrentUser} from "./supabaseClient"
import {useAuth} from "./AuthContext"

/**
 * Fetch all published surveys from database owned by the current user
 * @returns {Promise<Array>} Array of survey objects with metadata
 */
async function listSurveys() {
  if (!supabase) throw new Error("Supabase not configured")

  // Get current user
  const user = await getCurrentUser()
  if (!user) {
    throw new Error("Please log in to view your surveys")
  }

  const {data, error} = await supabase
    .from("surveys")
    .select("id, title, created_at, status")
    .eq("owner_id", user.id) // Only get surveys owned by this user
    .order("created_at", {ascending: false})
    .limit(25)
  if (error) throw error
  return data
}

async function fetchSurveyResults(surveyId) {
  if (!supabase) throw new Error("Supabase not configured")
  // Get survey JSON definition
  const survey = await getSurvey(surveyId)
  // Build a name->title map for nicer headers in fallback
  const nameToTitle = (() => {
    const map = {}
    const pages = survey?.definition?.pages || []
    const scan = (els = []) => {
      for (const el of els) {
        if (!el) continue
        if (el.elements) scan(el.elements)
        if (el.name) map[el.name] = el.title || el.name
      }
    }
    pages.forEach((p) => scan(p.elements || []))
    return map
  })()
  // Keep question order from survey definition
  const nameOrder = (() => {
    const list = []
    const pages = survey?.definition?.pages || []
    const scan = (els = []) => {
      for (const el of els) {
        if (!el) continue
        if (el.elements) scan(el.elements)
        if (el.name) list.push(el.name)
      }
    }
    pages.forEach((p) => scan(p.elements || []))
    return list
  })()
  // Map value->text for choice-based questions (radiogroup/checkbox/dropdown)
  const nameToChoices = (() => {
    const map = {}
    const pages = survey?.definition?.pages || []
    const scan = (els = []) => {
      for (const el of els) {
        if (!el) continue
        if (el.elements) scan(el.elements)
        if (el.name && Array.isArray(el.choices)) {
          const valToText = {}
          el.choices.forEach((ch) => {
            if (typeof ch === "string") {
              valToText[ch] = ch
            } else if (ch && typeof ch === "object") {
              const v = ch.value ?? ch.text
              const t = ch.text ?? ch.value
              if (v !== undefined) valToText[v] = t ?? String(v)
            }
          })
          map[el.name] = valToText
        }
      }
    }
    pages.forEach((p) => scan(p.elements || []))
    return map
  })()
  // Get raw answers keyed by response (SurveyJS Analytics loves array of response objects)
  // We'll pivot survey_answers rows into [{ q1: val, q2: val, ... }, ...]
  const [ansRes, respRes] = await Promise.all([
    supabase.from("survey_answers").select("response_id, question_name, value").eq("survey_id", surveyId),
    supabase
      .from("survey_responses")
      .select("id, meta, submitted_at")
      .eq("survey_id", surveyId)
      .not("submitted_at", "is", null),
  ])
  if (ansRes.error) throw ansRes.error
  if (respRes.error) throw respRes.error

  let responses = []
  let responseCount = 0
  const answers = ansRes.data || []
  if (answers.length > 0) {
    const map = new Map()
    for (const row of answers) {
      if (!map.has(row.response_id)) map.set(row.response_id, {})
      const obj = map.get(row.response_id)
      obj[row.question_name] = row.value
    }
    responses = Array.from(map.values())
    responseCount = map.size
  } else {
    // Fallback: reconstruct responses from meta.answersMap snapshot
    const metas = respRes.data || []
    const built = []
    for (const r of metas) {
      const m = r?.meta || {}
      const mapObj = m.answersMap
      if (mapObj && typeof mapObj === "object") {
        built.push({...mapObj})
      }
    }
    responses = built
    responseCount = built.length
  }
  return {
    surveyJson: survey.definition,
    responses,
    responseCount,
    answersCount: answers.length,
    nameToTitle,
    nameOrder,
    nameToChoices,
  }
}

async function fetchCounts(surveyId) {
  if (!supabase) throw new Error("Supabase not configured")
  const [resp, ans] = await Promise.all([
    supabase
      .from("survey_responses")
      .select("id", {count: "exact", head: true})
      .eq("survey_id", surveyId)
      .not("submitted_at", "is", null),
    supabase.from("survey_answers").select("id", {count: "exact", head: true}).eq("survey_id", surveyId),
  ])
  if (resp.error) throw resp.error
  if (ans.error) throw ans.error
  return {responses: resp.count || 0, answers: ans.count || 0}
}

function Dashboard() {
  const {user, loading: authLoading, currentOrg} = useAuth()
  const [searchParams] = useSearchParams()
  const isWelcome = searchParams.get("welcome") === "true"
  const [surveys, setSurveys] = React.useState([])
  const [activeId, setActiveId] = React.useState("")
  const panelRef = React.useRef(null)
  const tableRef = React.useRef(null)
  const chartsRef = React.useRef(null)
  const chartInstancesRef = React.useRef([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState("")
  const [metrics, setMetrics] = React.useState({responses: 0, answers: 0})
  const [reloadKey, setReloadKey] = React.useState(0)
  const [activeTab, setActiveTab] = React.useState("analytics") // Default to analytics tab
  const [surveyData, setSurveyData] = React.useState(null) // Store data to prevent re-clearing

  // Add logging for tab changes
  React.useEffect(() => {
      }, [activeTab])
  const renderFallbackTable = React.useCallback(
    (rootEl, responses, nameToTitle = {}, nameOrder = [], nameToChoices = {}) => {
      if (!responses || responses.length === 0) return
      const presentKeys = Array.from(new Set(responses.flatMap((r) => Object.keys(r || {}))))
      // Order columns by survey order first, then any extra keys
      const ordered = [
        ...nameOrder.filter((n) => presentKeys.includes(n)),
        ...presentKeys.filter((k) => !nameOrder.includes(k)),
      ]
      const allKeys = ordered
      if (allKeys.length === 0) return
      const wrap = document.createElement("div")
      wrap.style.padding = "0.5rem"
      wrap.style.background = "rgba(0,0,0,0.05)"
      wrap.style.borderRadius = "8px"
      const title = document.createElement("div")
      title.style.margin = "0 0 .5rem 0"
      title.style.color = "#000"
      title.style.fontWeight = "600"
      const table = document.createElement("table")
      table.style.width = "100%"
      table.style.borderCollapse = "collapse"
      const th = document.createElement("tr")
      allKeys.forEach((k) => {
        const h = document.createElement("th")
        h.textContent = nameToTitle[k] || k
        h.style.textAlign = "left"
        h.style.padding = "6px 8px"
        h.style.borderBottom = "1px solid #ccc"
        h.style.color = "#000"
        th.appendChild(h)
      })
      table.appendChild(th)
      const formatVal = (name, v) => {
        const map = nameToChoices?.[name] || null
        if (Array.isArray(v)) {
          return v
            .map((x) =>
              map && x in map ? map[x] : typeof x === "object" ? JSON.stringify(x) : String(x ?? "")
            )
            .join(", ")
        }
        if (map && v in map) return map[v]
        return typeof v === "object" ? JSON.stringify(v) : String(v ?? "")
      }
      responses.forEach((r) => {
        const tr = document.createElement("tr")
        allKeys.forEach((k) => {
          const td = document.createElement("td")
          const v = r?.[k]
          td.textContent = formatVal(k, v)
          td.style.padding = "6px 8px"
          td.style.borderBottom = "1px solid #eee"
          td.style.color = "#000"
          tr.appendChild(td)
        })
        table.appendChild(tr)
      })
      wrap.appendChild(title)
      wrap.appendChild(table)
      rootEl.appendChild(wrap)
    },
    []
  )
  const sanitizeSurveyJson = React.useCallback((json) => {
    const sj = json && typeof json === "object" ? JSON.parse(JSON.stringify(json)) : {}
    // Ensure pages is an array with at least one element array
    if (!Array.isArray(sj.pages)) {
      // Some schemas might have top-level elements
      if (Array.isArray(sj.elements)) {
        sj.pages = [{name: "page1", elements: sj.elements}]
        delete sj.elements
      } else {
        sj.pages = [{name: "page1", elements: []}]
      }
    }
    // Normalize each page's elements to an array and drop invalid items
    sj.pages = sj.pages.map((p, idx) => {
      const elements = Array.isArray(p?.elements) ? p.elements : []
      const clean = elements.filter((e) => e && typeof e === "object" && e.name && e.type)
      return {name: p?.name || `page${idx + 1}`, elements: clean}
    })
    return sj
  }, [])

  React.useEffect(() => {
    if (authLoading || !user) return

    let cancelled = false
    ;(async () => {
      try {
        const list = await listSurveys()
        if (cancelled) return
        setSurveys(list)
        if (list.length && !activeId) setActiveId(list[0].id)
      } catch (e) {
        if (!cancelled) {
          setError("Failed to load surveys")
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, authLoading])

  React.useEffect(() => {
    if (!activeId) return
    let cancelled = false
    setLoading(true)
    setError("")
    ;(async () => {
      try {
        const [result, counts] = await Promise.all([fetchSurveyResults(activeId), fetchCounts(activeId)])
                const {surveyJson, responses, responseCount, answersCount} = result
        if (cancelled) return
        // Compute answers count from responses (fallback) when DB answers are 0
        const computedAnswersFromResponses = Array.isArray(responses)
          ? responses.reduce((acc, r) => {
              const vals = Object.values(r || {})
              const n = vals.filter((v) => !(v === undefined || (Array.isArray(v) && v.length === 0))).length
              return acc + n
            }, 0)
          : 0
        const displayResponses = counts.responses ?? responseCount
        let displayAnswers = counts.answers ?? answersCount
        if ((!displayAnswers || displayAnswers === 0) && computedAnswersFromResponses > 0) {
          displayAnswers = computedAnswersFromResponses
        }
        const mergedCounts = {responses: displayResponses || 0, answers: displayAnswers || 0}
        setMetrics(mergedCounts)

        // Clear previous content and charts
                if (tableRef.current) {
                    tableRef.current.innerHTML = ""
        }
        if (chartsRef.current) {
                    chartsRef.current.innerHTML = ""
        }
        // Destroy previous charts/panel if present
        if (panelRef.current?.dispose) {
          panelRef.current.dispose()
          panelRef.current = null
        }
        if (chartInstancesRef.current.length) {
                    chartInstancesRef.current.forEach((c) => {
            try {
              c.destroy()
            } catch {}
          })
          // Reset to an empty array (not a ref object)
          chartInstancesRef.current = []
        }

        // Empty state: no responses yet
        if (!result.responses || result.responses.length === 0) {
          if (tableRef.current)
            tableRef.current.innerHTML =
              "<div style='padding:.5rem;color:black;'>No answers found for this survey yet.</div>"
          if (chartsRef.current)
            chartsRef.current.innerHTML =
              "<div style='padding:.5rem;color:black;'>No data available for charts.</div>"
          return
        }

        // Always render both table and charts data
                if (tableRef.current) {
                    renderFallbackTable(
            tableRef.current,
            result.responses,
            result.nameToTitle,
            result.nameOrder,
            result.nameToChoices
          )
                  } else {
          console.error("[Dashboard] tableRef.current is null!")
        }
        // Render simple charts using Chart.js directly
        try {
          if (chartsRef.current) {
                        const sj = sanitizeSurveyJson(surveyJson || {})
            // Build question meta
            const qMetas = []
            ;(sj.pages || []).forEach((p) => {
              ;(p.elements || []).forEach((el) => {
                if (!el || !el.name || !el.type) return
                const type = el.type
                const title = el.title || el.name
                const rateMax = typeof el.rateMax === "number" ? el.rateMax : 5
                const choices = Array.isArray(el.choices)
                  ? el.choices.map((ch) =>
                      typeof ch === "string"
                        ? {value: ch, text: ch}
                        : {value: ch.value ?? ch.text, text: ch.text ?? ch.value}
                    )
                  : []
                qMetas.push({name: el.name, type, title, rateMax, choices})
              })
            })
            // Helper to count values
            const countMap = (arr) =>
              arr.reduce((m, v) => {
                m.set(v, (m.get(v) || 0) + 1)
                return m
              }, new Map())
            const makeCanvas = () => {
              const wrap = document.createElement("div")
              wrap.style.marginBottom = "16px"
              const h = document.createElement("div")
              h.style.fontWeight = "600"
              h.style.margin = "0 0 6px 0"
              h.style.color = "#000"
              const c = document.createElement("canvas")
              wrap.appendChild(h)
              wrap.appendChild(c)
              chartsRef.current.appendChild(wrap)
              return {wrap, h, c}
            }

            // Beautiful color palettes for different chart types
            const colorPalettes = {
              rating: ["#ff6b6b", "#feca57", "#48dbfb", "#0abde3", "#00d2d3", "#ff9ff3", "#54a0ff"],
              pie: [
                "#6c5ce7",
                "#a29bfe",
                "#fd79a8",
                "#fdcb6e",
                "#e17055",
                "#81ecec",
                "#74b9ff",
                "#55a3ff",
                "#fd79a8",
                "#fdcb6e",
              ],
              bar: [
                "#00b894",
                "#00cec9",
                "#0984e3",
                "#6c5ce7",
                "#fd79a8",
                "#fdcb6e",
                "#e17055",
                "#81ecec",
                "#74b9ff",
                "#a29bfe",
              ],
            }

            qMetas.forEach((q, qIndex) => {
              const vals = responses
                .map((r) => r?.[q.name])
                .filter((v) => v !== undefined && !(Array.isArray(v) && v.length === 0))
              if (vals.length === 0) return
              const {wrap, h, c} = makeCanvas()
              h.textContent = q.title
              let labels = []
              let data = []
              let type = "bar"
              let colors = []

              if (q.type === "rating") {
                labels = Array.from({length: q.rateMax}, (_, i) => String(i + 1))
                const counts = new Array(q.rateMax).fill(0)
                vals.forEach((v) => {
                  const idx = (Number(v) || 0) - 1
                  if (idx >= 0 && idx < counts.length) counts[idx]++
                })
                data = counts
                type = "bar"
                colors = colorPalettes.rating.slice(0, q.rateMax)
              } else if (q.type === "radiogroup" || q.type === "dropdown") {
                const labelByVal = new Map((q.choices || []).map((ch) => [String(ch.value), ch.text]))
                const mapped = vals.map((v) => labelByVal.get(String(v)) || String(v))
                const cm = countMap(mapped)
                labels = Array.from(cm.keys())
                data = Array.from(cm.values())
                type = "pie"
                colors = colorPalettes.pie.slice(0, labels.length)
              } else if (q.type === "checkbox") {
                const labelByVal = new Map((q.choices || []).map((ch) => [String(ch.value), ch.text]))
                const flat = vals
                  .flatMap((v) => (Array.isArray(v) ? v : [v]))
                  .map((v) => labelByVal.get(String(v)) || String(v))
                const cm = countMap(flat)
                labels = Array.from(cm.keys())
                data = Array.from(cm.values())
                type = "bar"
                colors = colorPalettes.bar.slice(0, labels.length)
              } else {
                // text/comment/other -> skip chart
                wrap.remove()
                return
              }

              const chartConfig = {
                type,
                data: {
                  labels,
                  datasets: [
                    {
                      label: q.title,
                      data,
                      backgroundColor: colors,
                      borderColor: colors.map((c) => c.replace(")", ", 0.8)")),
                      borderWidth: 2,
                      borderRadius: type === "bar" ? 4 : 0,
                      hoverBackgroundColor: colors.map((c) => c.replace(")", ", 0.8)")),
                      hoverBorderWidth: 3,
                    },
                  ],
                },
                options: {
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: {
                      display: type !== "bar",
                      position: "bottom",
                      labels: {
                        usePointStyle: true,
                        padding: 15,
                        font: {size: 12},
                      },
                    },
                    tooltip: {
                      backgroundColor: "rgba(0,0,0,0.8)",
                      titleColor: "#fff",
                      bodyColor: "#fff",
                      cornerRadius: 6,
                      displayColors: true,
                    },
                  },
                  scales:
                    type === "bar"
                      ? {
                          y: {
                            beginAtZero: true,
                            grid: {color: "rgba(0,0,0,0.1)"},
                            ticks: {font: {size: 11}},
                          },
                          x: {
                            grid: {display: false},
                            ticks: {font: {size: 11}},
                          },
                        }
                      : {},
                  animation: {
                    duration: 1500,
                    easing: "easeInOutQuart",
                  },
                },
              }

              const inst = new Chart(c.getContext("2d"), chartConfig)
              chartInstancesRef.current.push(inst)
                          })

            if (!chartsRef.current.children || chartsRef.current.children.length === 0) {
                            const note = document.createElement("div")
              note.style.padding = ".5rem"
              note.style.color = "#000"
              note.textContent = "No chartable questions found."
              chartsRef.current.appendChild(note)
            } else {
                          }
                      } else {
            console.error("[Dashboard] chartsRef.current is null!")
          }
        } catch (vizErr) {
          console.error("[Dashboard] Chart rendering failed:", vizErr)
          // Chart rendering failed, fallback table still available
        }
      } catch (e) {
        if (!cancelled) setError("Failed to load analytics")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [activeId, reloadKey, renderFallbackTable])
  return (
    <div className="dashboard-page">
      <header className="app-header">
        <div className="container">
          <h1>Dashboard</h1>
          <p>Visualize responses to your surveys.</p>
        </div>
      </header>

      {isWelcome && currentOrg && (
        <div className="welcome-banner">
          <div className="container">
            <div className="welcome-content">
              <span className="welcome-icon">🎉</span>
              <div>
                <h2>Welcome to {currentOrg.name}!</h2>
                <p>
                  Your {currentOrg.plan_type.charAt(0).toUpperCase() + currentOrg.plan_type.slice(1)}{" "}
                  organization has been created successfully. You can now start creating surveys and inviting
                  team members.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
      <main>
        <div className="container">
          {authLoading ? (
            <div className="loading-state">
              <div className="loading-spinner"></div>
              <p>Loading your dashboard...</p>
            </div>
          ) : !user ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔒</div>
              <h2>Authentication Required</h2>
              <p>Please log in to view and manage your surveys</p>
              <Link to="/login" className="btn">
                Login to Continue
              </Link>
            </div>
          ) : surveys.length === 0 && !loading ? (
            <div className="empty-state">
              <div className="empty-state-icon">📋</div>
              <h2>No surveys yet</h2>
              <p>Create your first survey to get started</p>
              <Link to="/surveybuilder" className="btn">
                ✨ Create New Survey
              </Link>
            </div>
          ) : (
            <>
              <section
                className="page-section"
                style={{
                  display: "flex",
                  gap: "1rem",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}>
                <div>
                  <label htmlFor="surveyPick" style={{marginRight: ".5rem"}}>
                    Survey
                  </label>
                  <select id="surveyPick" value={activeId} onChange={(e) => setActiveId(e.target.value)}>
                    {surveys.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} ({s.status}) · {s.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{display: "flex", gap: "1rem", alignItems: "center"}}>
                  <span style={{color: "#fff"}}>Responses: {metrics.responses}</span>
                  <span style={{color: "#fff"}}>Answers: {metrics.answers}</span>
                  <button className="btn" onClick={() => setReloadKey((k) => k + 1)}>
                    Refresh
                  </button>
                  {loading && <span>Loading…</span>}
                  {!loading && error && <span style={{color: "tomato"}}>{error}</span>}
                </div>
              </section>

              {/* Tab Navigation */}
              <section className="page-section">
                <div className="dashboard-tabs">
                  <button
                    className={`tab-button ${activeTab === "analytics" ? "active" : ""}`}
                    onClick={() => setActiveTab("analytics")}>
                    📊 Analytics
                  </button>
                  <button
                    className={`tab-button ${activeTab === "answers" ? "active" : ""}`}
                    onClick={() => setActiveTab("answers")}>
                    📋 Survey Answers
                  </button>
                </div>
              </section>

              {/* Tab Content */}
              <section className="page-section">
                <div className="tab-content" style={{display: activeTab === "analytics" ? "block" : "none"}}>
                  <h3 style={{marginTop: 0, color: "#fff", marginBottom: "1.5rem"}}>Survey Analytics</h3>
                  <div ref={chartsRef} style={{overflowX: "auto"}} />
                </div>

                <div className="tab-content" style={{display: activeTab === "answers" ? "block" : "none"}}>
                  <h3 style={{marginTop: 0, color: "#fff", marginBottom: "1.5rem"}}>Raw Survey Responses</h3>
                  <div ref={tableRef} style={{overflowX: "auto"}} />
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

export default Dashboard

