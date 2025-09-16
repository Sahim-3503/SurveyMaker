import React, { useMemo } from "react";
import { Model } from "survey-core";
import { Survey } from "survey-react-ui";
import { useParams, Link } from "react-router-dom";
import "./App.css";
import { getSurvey, recordStartResponse, submitResponse } from "./supabaseClient";

// Lightweight data hook to fetch a single survey
function useSurveyData(id) {
  const [state, setState] = React.useState({ loading: true, data: null, error: null });
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getSurvey(id);
        if (!cancelled) setState({ loading: false, data, error: null });
      } catch (e) {
        if (!cancelled) setState({ loading: false, data: null, error: e });
      }
    })();
    return () => { cancelled = true; };
  }, [id]);
  return state;
}

export default function RunSurvey() {
  const { id } = useParams();
  const { loading, data, error } = useSurveyData(id);
  const surveyModel = useMemo(() => (data?.definition ? new Model(data.definition) : null), [data]);

  React.useEffect(() => {
    if (!surveyModel || !data?.id) return;
    let responseId;
    // Start the response and keep a promise we can await on submit
    const startPromise = (async () => {
      try {
        responseId = await recordStartResponse({ surveyId: data.id, clientInfo: { ua: navigator.userAgent } });
        return responseId;
      } catch (e) {
        throw e;
      }
    })();

  surveyModel.onComplete.add(async (sender) => {
      try {
        // Ensure the response row exists and we have its id
        const ensuredId = responseId || await startPromise;
        // Build answers from the actual data object to avoid duplicate question names
        const raw = sender.data || {};
        const answers = Object.entries(raw)
          .filter(([, val]) => !(val === undefined || (Array.isArray(val) && val.length === 0)))
          .map(([name, val]) => ({ question_name: name, value: val }));
    await submitResponse({ responseId: ensuredId, answers, durationMs: null, meta: { survey_id: data.id } });
      } catch (e) {
        // Survey submission failed - could show user feedback here
      }
    });

    return () => {};
  }, [surveyModel, data]);

  return (
    <div className="run-survey-page">
      <div className="container" style={{ padding: "1rem" }}>
        <h1>Run Survey</h1>
        {loading && <p>Loading...</p>}
        {error && <p style={{ color: "tomato" }}>Failed to load survey.</p>}
        {surveyModel && (
          <div className="page-section survey-runner-section">
            <Survey model={surveyModel} />
          </div>
        )}
        <p style={{ marginTop: "0.75rem" }}>
          <Link to="/">Back to Home</Link>
        </p>
      </div>
    </div>
  );
}
