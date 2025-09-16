import React, { useState, useEffect, useRef } from "react";
import "survey-core/survey-core.css";
import "survey-creator-core/survey-creator-core.css";
import { SurveyCreatorComponent, SurveyCreator } from "survey-creator-react";
import "ace-builds/src-noconflict/ace";
import "ace-builds/src-noconflict/ext-searchbox";
import "ace-builds/src-noconflict/theme-clouds_midnight";
import "./App.css";
import * as Survey from "survey-core";
import { saveSurvey } from "./supabaseClient";

const defaultCreatorOptions = {
  showLogicTab: true,
  showJSONEditorTab: true,
  showTestSurveyTab: true,
  showTranslationTab: true,
  isAutoSave: false,
  collapseOnDrag: true,
  showSaveButton: true,
};

function SurveyBuilder() {
  const [shareUrl, setShareUrl] = useState("");
  const [showBanner, setShowBanner] = useState(false);
  const [creator] = useState(() => {
    const creatorInstance = new SurveyCreator({
      ...defaultCreatorOptions,
      showSaveButton: true,
    });
  creatorInstance.saveSurveyFunc = async (saveNo, callback) => {
      try {
        const surveyJson = creatorInstance.JSON;
        const title = surveyJson?.title || "Untitled Survey";
    const id = await saveSurvey({ title, json: surveyJson });
    const url = `${window.location.origin}/run/${id}`;
    setShareUrl(url);
    setShowBanner(true);
    creatorInstance.notify?.(`Saved!`, "info");
    try { await navigator.clipboard.writeText(url); } catch {}
        callback?.(saveNo, true);
      } catch (e) {
        console.error(e);
        creatorInstance.notify?.("Failed to save survey", "error");
        callback?.(saveNo, false);
      }
    };
    return creatorInstance;
  });
  const containerRef = useRef(null);

  useEffect(() => {
    const container = document.getElementById("survey-container");
    const wrapper = document.getElementById("survey-wrapper");
    const bar = document.getElementById("survey-scale-bar");
    if (!container || !bar) return;

    // Ensure initial values are numeric to allow first transition
    if (!container.style.height) container.style.height = getComputedStyle(container).height || "60vh";
    // Make container follow wrapper width, animate wrapper instead
    container.style.maxWidth = "100%";
    if (wrapper) {
      if (!wrapper.style.maxWidth) wrapper.style.maxWidth = getComputedStyle(wrapper).maxWidth || "1100px";
      wrapper.style.transition = "max-width 0.45s cubic-bezier(.4,0,.2,1)";
    }

    let expanded = false;
    bar.onclick = () => {
      expanded = !expanded;
      // Smoothly scale vertically and horizontally
      if (expanded) {
        container.style.height = "100vh";
        if (wrapper) wrapper.style.maxWidth = "96vw";
      } else {
        container.style.height = "60vh";
        if (wrapper) wrapper.style.maxWidth = "1100px";
      }
    };
  }, []);

  return (
    <div className="surveybuilder-page">
      <header className="app-header">
        <div className="container">
          <h1>Survey Builder</h1>
          <p>Create and design your survey below.</p>
        </div>
      </header>
      <main className="survey-main">
        <div className="container" id="survey-wrapper">
          {showBanner && (
            <div className="notice" style={{ marginBottom: "0.75rem" }}>
              <span>Shareable link: <a href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a></span>
              <div style={{ display: "flex", gap: ".5rem" }}>
                <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(shareUrl); } catch {} }}>Copy</button>
                <button className="close-btn" onClick={() => setShowBanner(false)}>✕</button>
              </div>
            </div>
          )}
          <div className="survey-container" id="survey-container">
            <SurveyCreatorComponent creator={creator} />
            <div className="survey-scale-bar" id="survey-scale-bar" />
          </div>
        </div>
      </main>
    </div>
  );
}

export default SurveyBuilder;
