/**
 * ==========================================================================
 * المختبر الابتكاري القرآني (Phase 4 Innovation Labs)
 * معالجة اللام الشمسية المتقدمة والتنقل السلس المباشر بين الآيات
 * ==========================================================================
 */

class QuranInnovationLabs {
  constructor() {
    this.recognition = null;
    this.isRecording = false;
    this.currentSurah = 1;
    this.currentAyah = 1;
    this.currentTestAyah = {
      surah: 1,
      ayah: 1,
      text: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
    };

    // Solar letters in Arabic (حروف اللام الشمسية)
    this.solarLetters = ["ت", "ث", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ل", "ن"];

    this.initSpeechRecognition();
  }

  // ------------------------------------------------------------------------
  // 1. Voice Recitation Checker: In-Lab Navigation & Setup
  // ------------------------------------------------------------------------
  initVoiceSelectors() {
    const surahSelect = document.getElementById("voice-surah-select");
    if (!surahSelect || !window.SURAHS_DATA) return;

    surahSelect.innerHTML = "";
    window.SURAHS_DATA.forEach(s => {
      const opt = document.createElement("option");
      opt.value = s.number;
      const cleanName = s.name.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "").trim();
      opt.textContent = `${s.number}. سورة ${cleanName}`;
      surahSelect.appendChild(opt);
    });

    surahSelect.value = this.currentSurah;
    this.updateAyahDropdown();
  }

  updateAyahDropdown() {
    const ayahSelect = document.getElementById("voice-ayah-select");
    if (!ayahSelect || !window.QURAN_UTHMANI) return;

    const surahObj = window.QURAN_UTHMANI.find(s => s.number === this.currentSurah);
    if (!surahObj) return;

    ayahSelect.innerHTML = "";
    surahObj.ayahs.forEach(a => {
      const opt = document.createElement("option");
      opt.value = a.numberInSurah;
      opt.textContent = `الآية ${a.numberInSurah}`;
      ayahSelect.appendChild(opt);
    });

    ayahSelect.value = this.currentAyah;
  }

  setTestAyah(surahNum, ayahNum) {
    this.currentSurah = parseInt(surahNum);
    this.currentAyah = parseInt(ayahNum);

    if (!window.QURAN_UTHMANI) return;
    const surahObj = window.QURAN_UTHMANI.find(s => s.number === this.currentSurah);
    if (!surahObj) return;

    const ayahObj = surahObj.ayahs.find(a => a.numberInSurah === this.currentAyah);
    if (!ayahObj) return;

    let text = ayahObj.text;
    // Strip leading Basmalah for non-Fatihah surahs if attached
    if (this.currentSurah !== 1 && this.currentAyah === 1 && text.startsWith("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ")) {
      text = text.replace("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ", "").trim();
    }

    this.currentTestAyah = {
      surah: this.currentSurah,
      ayah: this.currentAyah,
      text: text
    };

    // Update UI elements
    const targetTextEl = document.getElementById("voice-test-target-text");
    const metaBadge = document.getElementById("voice-test-meta-badge");
    const resBox = document.getElementById("voice-result-box");
    const surahSelect = document.getElementById("voice-surah-select");
    const ayahSelect = document.getElementById("voice-ayah-select");

    if (targetTextEl) targetTextEl.textContent = text;
    if (metaBadge) metaBadge.innerHTML = `<i class="fas fa-quran"></i> سورة ${surahObj.name} - الآية ${this.currentAyah}`;
    if (resBox) resBox.textContent = "اضغط على الميكروفون وتلُ هذه الآية الكريمة بصوتك المبارك.";

    if (surahSelect) surahSelect.value = this.currentSurah;
    this.updateAyahDropdown();

    // Also sync Spaced Memorizer
    this.setupMemorizeCard(text);
  }

  onSurahSelectChange(surahNum) {
    this.setTestAyah(surahNum, 1);
  }

  onAyahSelectChange(ayahNum) {
    this.setTestAyah(this.currentSurah, ayahNum);
  }

  nextTestAyah() {
    if (!window.QURAN_UTHMANI) return;
    const surahObj = window.QURAN_UTHMANI.find(s => s.number === this.currentSurah);
    if (!surahObj) return;

    if (this.currentAyah < surahObj.ayahs.length) {
      this.setTestAyah(this.currentSurah, this.currentAyah + 1);
    } else if (this.currentSurah < 114) {
      // Advance to next Surah
      this.setTestAyah(this.currentSurah + 1, 1);
    } else {
      alert("وصلت إلى نهاية القرآن الكريم المبارك! تقبل الله طاعاتكم.");
    }
  }

  prevTestAyah() {
    if (this.currentAyah > 1) {
      this.setTestAyah(this.currentSurah, this.currentAyah - 1);
    } else if (this.currentSurah > 1) {
      // Go to previous Surah, last Ayah
      const prevSurahObj = window.QURAN_UTHMANI.find(s => s.number === this.currentSurah - 1);
      const lastAyah = prevSurahObj ? prevSurahObj.ayahs.length : 1;
      this.setTestAyah(this.currentSurah - 1, lastAyah);
    }
  }

  listenTargetAyah() {
    if (window.quranPlayer) {
      window.quranPlayer.playAyah(this.currentSurah, this.currentAyah);
    }
  }

  // ------------------------------------------------------------------------
  // 2. Advanced Arabic & Solar Lam Normalization Engine
  // ------------------------------------------------------------------------
  normalizeText(word) {
    if (!word) return "";
    return word
      // Remove all Quranic symbols, diacritics, sukun, shaddah, tanween, dagger alifs
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
      // Normalize all forms of Hamza and Alif (إ أ آ ٱ) to simple ا
      .replace(/[إأآٱ]/g, "ا")
      // Normalize Taa Marbuta (ة) to ه
      .replace(/ة/g, "ه")
      // Normalize Alif Maqsura (ى) to ي
      .replace(/ى/g, "ي")
      // Remove punctuation and non-Arabic letters
      .replace(/[^\u0621-\u064A]/g, "")
      .trim();
  }

  /**
   * Generates phonetic and orthographic variants for a word,
   * specially addressing Solar Lam (اللام الشمسية) assimilation.
   */
  getWordEquivalents(word) {
    const norm = this.normalizeText(word);
    if (!norm) return [];

    const variants = new Set([norm]);

    // Handle "لله" vs "الله"
    if (norm === "لله" || norm === "الله") {
      variants.add("لله");
      variants.add("الله");
    }

    // Handle Solar Lam (اللام الشمسية)
    // If word starts with "ال" and the 3rd letter is a solar letter:
    if (norm.startsWith("ال") && norm.length > 2) {
      const solarLetter = norm[2];
      const stem = norm.substring(2);
      if (this.solarLetters.includes(solarLetter)) {
        // e.g. "الرحمن": speech-to-text might transcribe as "ارحمن" or "رحمن"
        variants.add(stem);             // "رحمن"
        variants.add("ا" + stem);        // "ارحمن"
        variants.add("ال" + stem);       // "الرحمن"
      }
    } else if (norm.startsWith("ا") && norm.length > 2) {
      // If speech-to-text transcribed assimilated solar lam as "ارحمن" or "اصراط"
      const solarLetter = norm[1];
      const stem = norm.substring(1);
      if (this.solarLetters.includes(solarLetter)) {
        variants.add(stem);             // "رحمن"
        variants.add("ال" + stem);       // "الرحمن"
      }
    } else if (this.solarLetters.includes(norm[0])) {
      // If target or speech omitted "ال" (e.g. "رحمن")
      variants.add("ال" + norm);
      variants.add("ا" + norm);
    }

    // Alternative phonetic exchanges: e.g. "الصراط" vs "السراط"
    if (norm.includes("صراط")) {
      variants.add("صراط");
      variants.add("الصراط");
      variants.add("اصراط");
      variants.add("سراط");
      variants.add("السراط");
      variants.add("اسراط");
    }

    // Dagger Alif expansions: "الرحمن" <=> "الرحمان", "هذا" <=> "هاذا", "الصلوة" <=> "الصلاة"
    if (norm.includes("رحمن")) variants.add(norm.replace("رحمن", "رحمان"));
    if (norm.includes("رحمان")) variants.add(norm.replace("رحمان", "رحمن"));

    return Array.from(variants);
  }

  // Levenshtein distance for close phonetic match
  levenshtein(a, b) {
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    return matrix[b.length][a.length];
  }

  isWordMatch(targetWord, spokenWordsList) {
    const targetVariants = this.getWordEquivalents(targetWord);

    for (const spoken of spokenWordsList) {
      const spokenVariants = this.getWordEquivalents(spoken);

      // 1. Direct cross-variant intersection
      for (const tv of targetVariants) {
        if (spokenVariants.includes(tv)) return true;
      }

      // 2. Substring matching for joined prepositions (e.g. "وبالرحمن", "للرحمن")
      for (const tv of targetVariants) {
        for (const sv of spokenVariants) {
          if (sv === tv || (sv.length >= 4 && (sv.includes(tv) || tv.includes(sv)))) {
            return true;
          }
        }
      }

      // 3. Fuzzy Levenshtein Distance (accepts 1 edit distance for words >= 3 letters)
      for (const tv of targetVariants) {
        for (const sv of spokenVariants) {
          const maxLen = Math.max(tv.length, sv.length);
          if (maxLen >= 4 && this.levenshtein(tv, sv) <= 1) {
            return true;
          }
          if (maxLen >= 7 && this.levenshtein(tv, sv) <= 2) {
            return true;
          }
        }
      }
    }

    return false;
  }

  // ------------------------------------------------------------------------
  // 3. Speech Recognition Engine & Evaluation
  // ------------------------------------------------------------------------
  initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = "ar-SA";
      this.recognition.continuous = true;
      this.recognition.interimResults = true;

      this.recognition.onstart = () => {
        this.isRecording = true;
        this.updateMicButtonUI(true);
      };

      this.recognition.onresult = (event) => {
        this._hasCapturedSpeech = true;
        let transcript = "";
        for (let i = 0; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript + " ";
        }
        this.evaluateRecitation(transcript);
      };

      this.recognition.onerror = (event) => {
        console.warn("Speech recognition notice:", event.error);
        this.isRecording = false;
        this.updateMicButtonUI(false);
        const display = document.getElementById("voice-result-box");
        if (!display) return;

        if (event.error === "no-speech") {
          display.innerHTML = `
            <div style="color: #fbbf24; font-size: 0.95rem; padding: 10px; background: rgba(251, 191, 36, 0.1); border-radius: 8px; border: 1px dashed rgba(251, 191, 36, 0.4);">
              <i class="fas fa-info-circle"></i> لم يُلتقط صوت تلاوة بعد.. اضغط على زر الميكروفون واقرأ بصوت واضح، أو جرب التلاوة النموذجية أدناه.
            </div>`;
          return;
        }

        let errMsg = "حدث تنبيه أثناء التعرف الصوتي.";
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          errMsg = "لم يتم منح إذن استخدام الميكروفون في المتصفح. يُرجى النقر على أيقونة القفل 🔒 في شريط عنوان المتصفح والسماح بالميكروفون (Microphone: Allow).";
        } else if (event.error === "network") {
          errMsg = "خدمة التعرف على الصوت باللغة العربية تتطلب اتصالاً بالإنترنت في متصفح Chrome/Edge.";
        } else if (event.error === "audio-capture") {
          errMsg = "تعذر العثور على ميكروفون موصول بجهازك. يُرجى التحقق من توصيل المايكروفون وإعادة المحاولة.";
        }

        display.innerHTML = `
          <div style="color: #f87171; font-size: 0.95rem; padding: 12px; background: rgba(248, 113, 113, 0.1); border-radius: 8px; border: 1px solid rgba(248, 113, 113, 0.3); line-height: 1.8;">
            <div style="font-weight: bold; margin-bottom: 6px;"><i class="fas fa-exclamation-triangle"></i> سبب عدم التقاط الصوت:</div>
            <div>${errMsg}</div>
            <div style="margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="action-pill-btn" style="background: rgba(212, 175, 55, 0.2); border-color: var(--gold-primary); color: var(--gold-light); font-size: 0.85rem; padding: 4px 12px;" onclick="quranLabs.simulateSampleRecitation()">
                <i class="fas fa-play-circle"></i> تجربة تقييم تلاوة نموذجية تلقائية
              </button>
            </div>
          </div>`;
      };

      this.recognition.onend = () => {
        this.isRecording = false;
        this.updateMicButtonUI(false);
        const display = document.getElementById("voice-result-box");
        if (display && !this._hasCapturedSpeech) {
          display.innerHTML = `
            <div style="color: #fbbf24; font-size: 0.92rem; padding: 12px; background: rgba(251, 191, 36, 0.1); border-radius: 8px; border: 1px dashed rgba(251, 191, 36, 0.4); line-height: 1.7;">
              <div style="font-weight: bold; margin-bottom: 4px;"><i class="fas fa-info-circle"></i> لم يُلتقط صوت أثناء التسجيل:</div>
              <div>اضغط على زر الميكروفون وتلُ الآية بصوت واضح، أو اضغط زر <strong>"تجربة تقييم تلاوة نموذجية"</strong> لفحص دقة المحرك فوراً.</div>
            </div>`;
        }
      };
    }
  }

  toggleVoiceTest() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("متصفحك الحالي لا يدعم التعرف الصوتي المباشر. يُرجى استخدام متصفح Google Chrome أو Microsoft Edge.");
      return;
    }

    if (this.isRecording) {
      if (this.recognition) {
        try { this.recognition.stop(); } catch(e){}
      }
      this.isRecording = false;
      this.updateMicButtonUI(false);
      return;
    }

    this._hasCapturedSpeech = false;
    const display = document.getElementById("voice-result-box");
    if (display) {
      display.innerHTML = `<span style="color:var(--gold-light);"><i class="fas fa-spinner fa-spin"></i> جاري الاستماع لتلاوتك العطرة.. اقرأ الآن بصوت كريم</span>`;
    }

    // فحص وتأكيد إذن الميكروفون لتفادي التعليق الصامت
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then((stream) => {
          stream.getTracks().forEach(t => t.stop());
          this._startRecognitionNow();
        })
        .catch((err) => {
          console.warn("Mic permission notice:", err);
          this._startRecognitionNow();
        });
    } else {
      this._startRecognitionNow();
    }
  }

  _startRecognitionNow() {
    try {
      if (!this.recognition) {
        this.initSpeechRecognition();
      }
      this.recognition.start();
    } catch (e) {
      console.warn("Recognition start error:", e);
      this.initSpeechRecognition();
      try { this.recognition.start(); } catch(err){}
    }
  }

  simulateSampleRecitation() {
    const text = (this.currentTestAyah && this.currentTestAyah.text) ? this.currentTestAyah.text : "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";
    const display = document.getElementById("voice-result-box");
    if (display) {
      display.innerHTML = `<span style="color:var(--gold-light);"><i class="fas fa-spinner fa-spin"></i> جاري محاكاة تلاوة الآية واختبار مطابقة مخارج الحروف واللام الشمسية...</span>`;
    }
    setTimeout(() => {
      this.evaluateRecitation(text);
    }, 600);
  }

  updateMicButtonUI(recording) {
    const btn = document.getElementById("mic-record-btn");
    const status = document.getElementById("mic-status-label");
    if (btn) {
      btn.classList.toggle("recording", recording);
      btn.innerHTML = recording ? '<i class="fas fa-stop"></i>' : '<i class="fas fa-microphone"></i>';
    }
    if (status) {
      status.textContent = recording ? "🔴 جاري الاستماع.. اضغط مرة أخرى عند الانتهاء من التلاوة" : "اضغط على الميكروفون وابدأ بالقراءة";
    }
  }

  evaluateRecitation(spokenText) {
    const display = document.getElementById("voice-result-box");
    if (!display || !spokenText.trim()) return;

    // Split spoken text into raw tokens
    const spokenTokens = spokenText.trim().split(/\s+/).filter(t => t.length > 0);
    // Split target ayah text
    const targetWords = this.currentTestAyah.text.split(/\s+/).filter(w => w.length > 0);

    let html = "";
    let correctCount = 0;

    targetWords.forEach(w => {
      const match = this.isWordMatch(w, spokenTokens);
      if (match) {
        html += `<span class="word-correct">${w} </span>`;
        correctCount++;
      } else {
        html += `<span class="word-missed">${w} </span>`;
      }
    });

    const accuracy = Math.round((correctCount / targetWords.length) * 100);
    const isMastered = accuracy >= 80;

    let feedbackColor = isMastered ? "#34d399" : (accuracy >= 50 ? "#fbbf24" : "#f87171");
    let feedbackMsg = isMastered ? "ما شاء الله! تلاوة متقنة ومباركة 🎉" : "تلاوة طيبة.. حاول تكرار نطق الكلمات المظللة بالأحمر بدقة.";

    display.innerHTML = `
      <div style="font-size:0.85rem; color: var(--gold-light); margin-bottom:10px; background:rgba(8,17,30,0.5); padding:8px 12px; border-radius:8px;">
        <i class="fas fa-comment-dots"></i> النص الملتقط صوتياً: "${spokenText.trim()}"
      </div>
      <div style="font-size:1.7rem; line-height:2.3; margin-bottom:12px;">${html}</div>
      <div style="font-size:0.95rem; color:${feedbackColor}; font-weight:bold; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <span>نسبة الدقة والتطابق: ${accuracy}% - ${feedbackMsg}</span>
        ${isMastered ? `<button class="verse-btn" style="background:rgba(52,211,153,0.2); border-color:#34d399; color:#34d399;" onclick="quranLabs.nextTestAyah()"><i class="fas fa-forward"></i> انتقال للآية التالية</button>` : ''}
      </div>
    `;

    // Auto-advance if mastered and checkbox checked
    const autoAdvance = document.getElementById("voice-auto-advance");
    if (isMastered && autoAdvance && autoAdvance.checked && !this._autoAdvanceTimer) {
      this._autoAdvanceTimer = setTimeout(() => {
        this._autoAdvanceTimer = null;
        if (this.isRecording) {
          try { this.recognition.stop(); } catch(e){}
        }
        this.nextTestAyah();
      }, 2200);
    }
  }

  // ------------------------------------------------------------------------
  // 4. Spaced Repetition Memorizer
  // ------------------------------------------------------------------------
  setupMemorizeCard(ayahText) {
    const container = document.getElementById("memorize-card-content");
    if (!container) return;

    const words = ayahText.split(/\s+/);
    let html = "";

    words.forEach((w, idx) => {
      const shouldHide = idx % 2 === 1;
      if (shouldHide) {
        html += `<span class="hidden-word" onclick="this.classList.toggle('revealed')">${w}</span> `;
      } else {
        html += `<span>${w}</span> `;
      }
    });

    container.innerHTML = html;
  }

  revealAllWords() {
    document.querySelectorAll(".hidden-word").forEach(el => el.classList.add("revealed"));
  }

  // ------------------------------------------------------------------------
  // 5. Concept Mind Map for Surah
  // ------------------------------------------------------------------------
  renderConceptMap(surahNumber) {
    const mapBox = document.getElementById("concept-map-container");
    if (!mapBox) return;

    const maps = {
      1: {
        surah: "سورة الفاتحة",
        axes: [
          { title: "الثناء والحمد لله رب العالمين والرحمانية", color: "#3b82f6", ayat: "1 - 4" },
          { title: "إفراد العبادة والاستعانة بالله وتوحيد التوكل", color: "#10b981", ayat: "5" },
          { title: "طلب الهداية إلى الصراط المستقيم (صراط المنعم عليهم)", color: "#d4af37", ayat: "6 - 7" }
        ]
      },
      76: {
        surah: "سورة الإنسان (الدهر)",
        axes: [
          { title: "خلق الإنسان وابتلاؤه بالسبيل", color: "#3b82f6", ayat: "1 - 3" },
          { title: "إيثار الأبرار وإطعام المسكين واليتيم والأسير لوجه الله", color: "#10b981", ayat: "5 - 10" },
          { title: "نعيم الجنة والشراب الكافوري لأهل البيت", color: "#d4af37", ayat: "11 - 22" },
          { title: "أمر النبي بالصبر والذكر والتسبيح", color: "#8b5cf6", ayat: "23 - 31" }
        ]
      },
      36: {
        surah: "سورة يس (قلب القرآن)",
        axes: [
          { title: "صدق الرسالة المحمدية وإنذار الغافلين", color: "#3b82f6", ayat: "1 - 12" },
          { title: "قصة أصحاب القرية ومؤمن آل يس", color: "#10b981", ayat: "13 - 32" },
          { title: "آيات التوحيد وعظمة الخلق والآفاق", color: "#d4af37", ayat: "33 - 47" },
          { title: "النفخ في الصور ومشاهد القيامة والمعاد", color: "#ec4899", ayat: "48 - 70" }
        ]
      }
    };

    const data = maps[surahNumber] || {
      surah: `سورة رقم ${surahNumber}`,
      axes: [
        { title: "محور العقيدة والتوحيد", color: "#3b82f6", ayat: "القسم الأول" },
        { title: "محور الأحكام والتكليف والشريعة", color: "#10b981", ayat: "القسم الثاني" },
        { title: "محور القصص والعبرة ومآل الأمم", color: "#d4af37", ayat: "القسم الثالث" }
      ]
    };

    let html = `<div style="text-align:center; margin-bottom:20px;">
      <h3 style="color:var(--gold-light); font-size:1.3rem;">خريطة المحاور الموضوعية لـ (${data.surah})</h3>
      <p style="color:var(--text-muted); font-size:0.85rem;">ارتباط الآيات والمقاصد الكلية للسورة الشريفة</p>
    </div>
    <div style="display:flex; justify-content:center; gap:16px; flex-wrap:wrap;">`;

    data.axes.forEach((axis, i) => {
      html += `
        <div style="flex:1; min-width:220px; background:rgba(8,17,30,0.8); border:1px solid ${axis.color}; border-radius:14px; padding:18px; box-shadow: 0 4px 15px rgba(0,0,0,0.4);">
          <div style="color:${axis.color}; font-weight:bold; font-size:0.9rem; margin-bottom:6px;">محور ${i+1} [الآيات: ${axis.ayat}]</div>
          <div style="color:#f8fafc; font-size:1.05rem; line-height:1.6;">${axis.title}</div>
        </div>
      `;
    });

    html += `</div>`;
    mapBox.innerHTML = html;
  }

  // ------------------------------------------------------------------------
  // 6. Smart Khatma Planner
  // ------------------------------------------------------------------------
  calculateKhatma(days) {
    const totalPages = 604;
    const pagesPerDay = Math.ceil(totalPages / days);
    const pagesPerPrayer = (pagesPerDay / 5).toFixed(1);

    const resultBox = document.getElementById("khatma-result-box");
    if (resultBox) {
      resultBox.innerHTML = `
        <div style="background:rgba(8,17,30,0.8); border:1px solid var(--gold-primary); border-radius:14px; padding:20px; margin-top:16px;">
          <h4 style="color:var(--gold-light); font-size:1.1rem; margin-bottom:8px;">خطة ختم القرآن خلال ${days} يوماً:</h4>
          <ul style="color:#e2e8f0; line-height:2; list-style:none;">
            <li>📖 **الورد اليومي:** قرابة <strong>${pagesPerDay}</strong> صفحة يومياً (حوالي ${(pagesPerDay / 20).toFixed(1)} جزء).</li>
            <li>🕌 **التقسيم على الصلوات:** قراءة <strong>${pagesPerPrayer}</strong> صفحات بعد كل صلاة مفروضة.</li>
            <li>✨ **الدعاء المستحب:** قراءة دعاء الإمام السجاد (ع) المأثور عند إتمام الختمة المباركة.</li>
          </ul>
        </div>
      `;
    }
  }
}

window.quranLabs = new QuranInnovationLabs();
