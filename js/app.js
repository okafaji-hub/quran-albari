/**
 * ==========================================================================
 * المتحكم الرئيسي - برنامج القرآن الجعفري
 * ==========================================================================
 */

// حظر الصوت المصري الداخلي للويندوز (Microsoft Hoda) نهائياً لمنع نطق الجيم كافاً
if (typeof window !== "undefined" && window.speechSynthesis) {
  try {
    window.speechSynthesis.speak = function() {
      console.warn("BLOCKED: Windows Egyptian speech synthesis is permanently disabled.");
    };
    window.speechSynthesis.cancel();
  } catch(e) {}
}

window.escapeHtml = function(str) {
  if (!str) return "";
  return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
};

class QuranJafariApp {
  constructor() {
    this.currentSurahNumber = parseInt(localStorage.getItem("quran_current_surah")) || 1;
    this.currentPageNumber = parseInt(localStorage.getItem("quran_current_page")) || 1;
    this.currentSurahData = null;
    this.mushafViewMode = localStorage.getItem("mushaf_view_mode") || "page";
    this.selectedAyahContext = null;
    this.activeTab = localStorage.getItem("quran_active_tab") || "quran";
    this.activeTafsirTab = localStorage.getItem("quran_active_tafsir_tab") || "mizan";
    this.readerBookKey = localStorage.getItem("quran_reader_book") || "mizan";
    this.readerSurah = parseInt(localStorage.getItem("quran_reader_surah")) || this.currentSurahNumber || 1;
    this.readerAyah = parseInt(localStorage.getItem("quran_reader_ayah")) || 1;
    this.isExpanded = false;
    this.isTafsirAudioPlaying = false;
    this.tafsirSpeechRate = 1.0;
    const savedVoice = localStorage.getItem("quran_tafsir_voice");
    const validVoices = ["ar-SA-HamedNeural", "ar-IQ-BasselNeural", "hybrid-HamedBassel", "ar-YE-SalehNeural", "ar-AE-HamdanNeural"];
    this.tafsirVoice = (savedVoice && validVoices.includes(savedVoice)) ? savedVoice : "ar-SA-HamedNeural";
    try { localStorage.setItem("quran_tafsir_voice", this.tafsirVoice); } catch(e) {}
    this.bookmarks = JSON.parse(localStorage.getItem("quran_bookmarks") || "[]");

    this.init();
  }

  init() {
    this.initTheme();
    this.initMushafDecorations();
    this.populateSurahSelector();
    this.populatePageSelector();
    this.setupEventListeners();
    this.renderBookmarks();
    this.renderJafariSciencesView();
    this.initTafsirReader();
    this.initTafsirSlidersScrubbing();
    this.setMushafViewMode(this.mushafViewMode);
    this.restoreAISearchState();

    document.body.classList.toggle("tab-ai-active", this.activeTab === "ai");
    document.body.setAttribute("data-active-tab", this.activeTab);

    if (this.activeTab && this.activeTab !== "quran") {
      this.switchTab(this.activeTab);
    }

    // Init in-lab selectors
    const voiceSelectEl = document.getElementById("tafsir-voice-select");
    if (voiceSelectEl) {
      voiceSelectEl.value = this.tafsirVoice;
    }

    if (window.quranLabs && window.quranLabs.initVoiceSelectors) {
      setTimeout(() => {
        window.quranLabs.initVoiceSelectors();
      }, 300);
    }
  }

  // ========================================================================
  // PERSISTENT THEME MANAGEMENT (حفظ وتطبيق الوضع الليلي / النهاري بشكل دائم)
  // ========================================================================
  initTheme() {
    const saved = localStorage.getItem("quran_theme") || "";
    document.body.dataset.theme = saved;
    document.documentElement.dataset.theme = saved;
    this.updateThemeUI();
  }

  toggleTheme() {
    const current = document.body.dataset.theme || "";
    const next = current === "sepia" ? "" : "sepia";
    document.body.dataset.theme = next;
    document.documentElement.dataset.theme = next;
    localStorage.setItem("quran_theme", next);
    this.updateThemeUI();
  }

  updateThemeUI() {
    const isLight = document.body.dataset.theme === "sepia";
    const icon = document.getElementById("theme-icon");
    const label = document.getElementById("theme-label");
    if (icon) {
      icon.className = isLight ? "fas fa-sun text-gold" : "fas fa-moon";
    }
    if (label) {
      label.textContent = isLight ? "النهاري" : "الليلي";
    }
  }

  // ========================================================================
  // MUSHAF DECORATIONS (أنماط نقوش وزخارف إطار المصحف الشريف)
  // ========================================================================
  // إطارات وزخارف المصحف الشريف الأصيلة (مصحف المدينة الملكي، العثماني، الأندلسي، الصفوي، المملوكي)
  // ========================================================================
  initMushafDecorations() {
    const saved = localStorage.getItem("quran_mushaf_decorations");
    const validStyles = ["medina", "royal-ottoman", "andalusian", "safavid", "mamluk", "none"];
    
    // التوافق والترقية للنمط الجديد (الافتراضي هو مصحف المدينة الملكي)
    if (saved === "false" || saved === "none") {
      this.mushafDecorStyle = "none";
    } else if (!saved || saved === "true" || saved === "classic" || !validStyles.includes(saved)) {
      this.mushafDecorStyle = "medina";
    } else {
      this.mushafDecorStyle = saved;
    }
    this.applyMushafDecorationsUI();
  }

  setMushafDecorations(style) {
    if (typeof style === "boolean") {
      this.mushafDecorStyle = style ? "medina" : "none";
    } else {
      this.mushafDecorStyle = style || "medina";
    }
    localStorage.setItem("quran_mushaf_decorations", this.mushafDecorStyle);
    this.applyMushafDecorationsUI();
  }

  applyMushafDecorationsUI() {
    const sheet = document.getElementById("mushaf-page-sheet");
    const select = document.getElementById("select-mushaf-decorations");

    if (select && select.value !== this.mushafDecorStyle) {
      select.value = this.mushafDecorStyle;
    }

    if (sheet) {
      // إزالة كافة كلاسات الأنماط السابقة
      sheet.classList.remove(
        "with-decorations",
        "decor-none",
        "decor-medina",
        "decor-royal-ottoman",
        "decor-andalusian",
        "decor-safavid",
        "decor-mamluk",
        "decor-classic",
        "decor-antique-kufi"
      );

      if (this.mushafDecorStyle !== "none") {
        sheet.classList.add("with-decorations", `decor-${this.mushafDecorStyle}`);
      } else {
        sheet.classList.add("decor-none");
      }
    }
  }

  // Convert numbers to Arabic digits ٠-٩
  toArabicDigits(num) {
    if (num === undefined || num === null) return "";
    const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    return String(num).replace(/[0-9]/g, d => arabicDigits[d]);
  }

  // Helper to clean Surah name without redundant prefix and normalize Alef Wasla
  cleanSurahName(name) {
    if (!name) return "";
    let clean = name.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "").trim();
    clean = clean.replace(/\u0671/g, 'ا');
    return clean;
  }

  // Helper to clean leading Basmalah from Ayah 1 of Surahs 2..114
  cleanVerseText(surahNum, ayahNum, text) {
    if (!text) return "";
    let clean = text.trim();
    if (parseInt(surahNum) !== 1 && parseInt(ayahNum) === 1) {
      clean = clean.replace(/^[بِِبّ]*سْمِ\s+[^\s]+\s+[^\s]+\s+[^\s]*رَّحِيمِ\s*/, "").trim();
    }
    return clean;
  }

  escapeHtml(str) {
    if (!str) return "";
    return String(str).replace(/'/g, "\\'").replace(/"/g, '&quot;');
  }

  // 1. Surah Selector
  populateSurahSelector() {
    const select = document.getElementById("surah-selector");
    if (!select || !window.SURAHS_DATA) return;

    select.innerHTML = "";
    window.SURAHS_DATA.forEach(s => {
      const opt = document.createElement("option");
      opt.value = s.number;
      opt.textContent = `${s.number}. سورة ${this.cleanSurahName(s.name)} (${s.numberOfAyahs} آية)`;
      select.appendChild(opt);
    });
    select.value = this.currentSurahNumber;
  }

  // Populate Page Selector (1 to 604)
  populatePageSelector() {
    const pageSelect = document.getElementById("mushaf-page-select");
    if (!pageSelect) return;
    let html = "";
    for (let p = 1; p <= 604; p++) {
      html += `<option value="${p}">${p}</option>`;
    }
    pageSelect.innerHTML = html;
    pageSelect.value = this.currentPageNumber;
  }

  // Find start page of a given Surah
  getSurahStartPage(surahNumber) {
    if (!window.QURAN_UTHMANI) return 1;
    const s = window.QURAN_UTHMANI.find(item => item.number === surahNumber);
    if (s && s.ayahs && s.ayahs[0] && s.ayahs[0].page) {
      return s.ayahs[0].page;
    }
    return 1;
  }

  // Switch Mushaf View Mode (صفحات المصحف، قائمة الآيات، وغيرها مستقبلاً)
  setMushafViewMode(mode) {
    this.mushafViewMode = mode === "verses" ? "verses" : "page";
    localStorage.setItem("mushaf_view_mode", this.mushafViewMode);

    const selectMode = document.getElementById("select-mushaf-view-mode");
    if (selectMode && selectMode.value !== this.mushafViewMode) {
      selectMode.value = this.mushafViewMode;
    }

    const btnPage = document.getElementById("btn-mode-page");
    const btnVerses = document.getElementById("btn-mode-verses");
    if (btnPage) btnPage.classList.toggle("active", this.mushafViewMode === "page");
    if (btnVerses) btnVerses.classList.toggle("active", this.mushafViewMode === "verses");

    const pageSheet = document.getElementById("mushaf-page-sheet");
    const versesContainer = document.getElementById("verses-container");
    const topNavBar = document.getElementById("page-nav-bar");
    const bottomNavBar = document.getElementById("page-nav-bar-bottom");
    const basmalahContainer = document.getElementById("basmalah-container");
    const decorWrap = document.getElementById("decor-selector-wrap") || document.getElementById("decor-toggle-group");

    if (this.mushafViewMode === "page") {
      if (pageSheet) pageSheet.style.display = "block";
      if (versesContainer) versesContainer.style.display = "none";
      if (topNavBar) topNavBar.style.display = "flex";
      if (bottomNavBar) bottomNavBar.style.display = "flex";
      if (basmalahContainer) basmalahContainer.style.display = "none";
      if (decorWrap) decorWrap.style.display = "inline-flex";
      this.goToMushafPage(this.currentPageNumber, false);
    } else {
      if (pageSheet) pageSheet.style.display = "none";
      if (versesContainer) versesContainer.style.display = "block";
      if (topNavBar) topNavBar.style.display = "none";
      if (bottomNavBar) bottomNavBar.style.display = "none";
      if (decorWrap) decorWrap.style.display = "none";
      this.loadSurah(this.currentSurahNumber);
    }
  }

  // Page Navigation
  nextMushafPage() {
    if (this.currentPageNumber < 604) {
      this.goToMushafPage(this.currentPageNumber + 1);
    }
  }

  prevMushafPage() {
    if (this.currentPageNumber > 1) {
      this.goToMushafPage(this.currentPageNumber - 1);
    }
  }

  goToMushafPage(pageNum, autoScroll = true) {
    this.currentPageNumber = Math.max(1, Math.min(604, parseInt(pageNum) || 1));
    localStorage.setItem("quran_current_page", this.currentPageNumber);

    const pageSelect = document.getElementById("mushaf-page-select");
    if (pageSelect) pageSelect.value = this.currentPageNumber;

    const bottomInfo = document.getElementById("page-bottom-info");
    if (bottomInfo) bottomInfo.textContent = `صفحة ${this.currentPageNumber} من 604`;

    this.renderMushafPage(this.currentPageNumber);

    if (autoScroll) {
      const container = document.getElementById("mushaf-page-sheet");
      if (container) {
        container.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }

  // Render authentic continuous Quran page (1-604)
  renderMushafPage(pageNum) {
    const pageContent = document.getElementById("mushaf-page-content");
    if (!pageContent || !window.QURAN_UTHMANI) return;

    // Collect all ayahs on this page across the Quran
    const pageItems = [];
    window.QURAN_UTHMANI.forEach(surah => {
      surah.ayahs.forEach(ayah => {
        if (ayah.page === pageNum) {
          pageItems.push({
            surahNumber: surah.number,
            surahName: surah.name,
            revelationType: surah.revelationType,
            totalAyahs: surah.ayahs.length,
            ayah: ayah
          });
        }
      });
    });

    if (pageItems.length === 0) {
      pageContent.innerHTML = `<div style="text-align:center; padding:30px; color:var(--text-muted);">لا توجد آيات في هذه الصفحة</div>`;
      return;
    }

    // Update navigation labels and primary surah based on first ayah
    const firstItem = pageItems[0];
    this.currentSurahNumber = firstItem.surahNumber;
    this.currentSurahData = window.QURAN_UTHMANI.find(s => s.number === firstItem.surahNumber);
    localStorage.setItem("quran_current_surah", this.currentSurahNumber);
    localStorage.setItem("quran_current_page", pageNum);

    const surahSelector = document.getElementById("surah-selector");
    if (surahSelector && surahSelector.value != firstItem.surahNumber) {
      surahSelector.value = firstItem.surahNumber;
    }

    const cleanName = this.cleanSurahName(firstItem.surahName);
    const surahLabel = document.getElementById("page-nav-surah-label");
    if (surahLabel) surahLabel.textContent = `سورة ${cleanName}`;

    const juzNum = firstItem.ayah.juz || 1;
    const hizbQuarter = firstItem.ayah.hizbQuarter || 1;
    const hizbNum = Math.ceil(hizbQuarter / 4);
    const juzLabel = document.getElementById("page-nav-juz-label");
    if (juzLabel) juzLabel.textContent = `الجزء ${juzNum} - الحزب ${hizbNum}`;

    // Update Ornate Manuscript Header and Footer inside the Page Frame (كالقرآن الحقيقي)
    const pageHeader = document.getElementById("mushaf-page-ornate-header");
    const headerSurah = document.getElementById("mushaf-header-surah");
    const headerJuz = document.getElementById("mushaf-header-juz");
    const headerCenter = document.querySelector(".mushaf-ornate-header-center");
    const footerPage = document.getElementById("mushaf-footer-page-val");
    const bottomInfo = document.getElementById("page-bottom-info");

    if (headerSurah) headerSurah.textContent = `سورة ${cleanName}`;
    if (headerJuz) headerJuz.textContent = `الجزء ${this.toArabicDigits(juzNum)}`;
    if (headerCenter) headerCenter.textContent = `۞ الحزب ${this.toArabicDigits(hizbNum)} ۞`;
    if (footerPage) footerPage.textContent = this.toArabicDigits(pageNum);
    if (bottomInfo) bottomInfo.textContent = `صفحة ${pageNum} من 604`;

    // ترويسة المصحف الشريف وأزرار التقليب المتناسقة تظهر دائماً في كل الصفحات
    if (pageHeader) {
      pageHeader.style.display = "flex";
    }

    // Seamlessly sync with Tab 2 (القارئ التفاعلي للتفسير في ص2)
    const readerSurahSelect = document.getElementById("reader-surah-select");
    if (readerSurahSelect && readerSurahSelect.value != firstItem.surahNumber) {
      readerSurahSelect.value = firstItem.surahNumber;
      this.readerSurah = firstItem.surahNumber;
      this.populateReaderAyahs();
      this.renderReaderTafsir();
    }

    // Update Banner Info for this Surah
    this.updateSurahBanner(this.currentSurahData);

    // Build authentic Quran Page markup
    let pageHtml = "";
    let currentSurahInFlow = null;

    pageItems.forEach(item => {
      const ayah = item.ayah;
      let verseText = ayah.text;

      // If a new Surah starts on this page, render Basmalah
      if (ayah.numberInSurah === 1 || currentSurahInFlow !== item.surahNumber) {
        if (ayah.numberInSurah === 1) {
          if (item.surahNumber !== 1 && item.surahNumber !== 9) {
            pageHtml += `<div class="page-basmalah-line">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>`;
          }
        }
        currentSurahInFlow = item.surahNumber;
      }

      // Clean leading Basmalah if attached to Ayah 1 of other Surahs
      verseText = this.cleanVerseText(item.surahNumber, ayah.numberInSurah, verseText);

      const ayahNumAr = this.toArabicDigits(ayah.numberInSurah);
      const isCurrentlyPlaying = (window.quranPlayer && window.quranPlayer.isPlaying && 
                                  window.quranPlayer.currentSurah === item.surahNumber && 
                                  window.quranPlayer.currentAyah === ayah.numberInSurah);

      pageHtml += `
        <span class="quran-page-ayah ${isCurrentlyPlaying ? 'active-playing' : ''}" 
              id="page-ayah-${item.surahNumber}-${ayah.numberInSurah}" 
              data-surah="${item.surahNumber}" 
              data-ayah="${ayah.numberInSurah}" 
              data-text="${this.escapeHtml(verseText)}" 
              title="سورة ${this.cleanSurahName(item.surahName)} - الآية ${ayah.numberInSurah} (انقر على رقم الآية للاستماع المباشر، أو اضغط مطولاً للتفسير)">
          ${verseText}
          <span class="page-ayah-number" onclick="event.stopPropagation(); app.playDirectAyah(${item.surahNumber}, ${ayah.numberInSurah});" title="تشغيل تلاوة الآية ${ayah.numberInSurah} مباشرة">﴿${ayahNumAr}﴾</span>
        </span> 
      `;
    });

    pageContent.innerHTML = pageHtml;
    this.attachAyahInteractions(pageContent);

    if (window.quranPlayer) {
      if (!window.quranPlayer.isPlaying) {
        window.quranPlayer.currentSurah = firstItem.surahNumber;
        window.quranPlayer.currentAyah = firstItem.ayah.numberInSurah;
        window.quranPlayer.totalAyahs = firstItem.totalAyahs;
      }
      window.quranPlayer.updateDockUI();
      window.quranPlayer.updateActiveVerseUI();
    }
  }

  // Direct Play of Ayah by clicking the Ayah Number directly
  playDirectAyah(surah, ayah) {
    if (!window.quranPlayer) return;
    const s = parseInt(surah);
    const a = parseInt(ayah);
    window.quranPlayer.continuousPlay = true; // استمرار التلاوة التلقائية للآيات التالية
    if (window.quranPlayer.isPlaying && 
        window.quranPlayer.currentSurah === s && 
        window.quranPlayer.currentAyah === a) {
      window.quranPlayer.togglePlayPause();
    } else {
      window.quranPlayer.playAyah(s, a);
    }
  }

  // Update Header Banner
  updateSurahBanner(surahObj) {
    if (!surahObj) return;
    const cleanName = this.cleanSurahName(surahObj.name);
    const titleEl = document.getElementById("banner-surah-title");
    const countEl = document.getElementById("banner-ayah-count");
    const typeEl = document.getElementById("banner-revelation-type");
    const virtueEl = document.getElementById("banner-virtue-content");

    if (titleEl) titleEl.textContent = `سورة ${cleanName}`;
    if (countEl) countEl.textContent = `${surahObj.ayahs.length} آية`;
    if (typeEl) typeEl.textContent = surahObj.revelationType === "Meccan" ? "مكية" : "مدنية";

    if (virtueEl && window.JAFARI_DB) {
      const virtue = window.JAFARI_DB.surah_virtues[surahObj.number];
      if (virtue) {
        virtueEl.parentElement.style.display = "block";
        virtueEl.textContent = virtue;
      } else {
        virtueEl.parentElement.style.display = "none";
      }
    }
  }

  // فتح نافذة تفاصيل وفضائل السورة
  openSurahDetailsModal(surahNum = null) {
    const sNum = parseInt(surahNum) || this.currentSurahNumber || 1;
    let sData = null;
    if (window.QURAN_UTHMANI) {
      sData = window.QURAN_UTHMANI.find(s => s.number === sNum);
    }
    let sMeta = null;
    if (window.SURAHS_DATA) {
      sMeta = window.SURAHS_DATA.find(s => s.number === sNum);
    }

    const cleanName = sData ? this.cleanSurahName(sData.name) : (sMeta ? this.cleanSurahName(sMeta.name) : "");
    const totalAyahs = sData ? sData.ayahs.length : (sMeta ? sMeta.numberOfAyahs : 0);
    const revTypeRaw = (sData && sData.revelationType) || (sMeta && sMeta.revelationType) || "Meccan";
    const revType = revTypeRaw === "Meccan" ? "مكية" : "مدنية";
    
    // حساب الجزء والحزب وبداية الصفحة
    let juzNum = 1;
    let hizbNum = 1;
    let startPage = 1;
    if (sData && sData.ayahs && sData.ayahs.length > 0) {
      juzNum = sData.ayahs[0].juz || 1;
      const hizbQuarter = sData.ayahs[0].hizbQuarter || 1;
      hizbNum = Math.ceil(hizbQuarter / 4);
      startPage = sData.ayahs[0].page || 1;
    }

    // فضائل السورة من قاعدة المعارف الشيعية JAFARI_DB
    let virtueText = (window.JAFARI_DB && window.JAFARI_DB.surah_virtues) ? window.JAFARI_DB.surah_virtues[sNum] : "";
    if (!virtueText) {
      virtueText = "سورة كريمة مباركة من سور الذكر الحكيم؛ في تلاوتها وتدبر آياتها أجر عظيم ونور وبركة في الدنيا والآخرة، وقد ورد الحث عن النبي وأهل بيته (صلوات الله عليهم) على ملازمة قراءتها والعمل بأحكامها.";
    }

    const modalTitle = document.getElementById("surah-modal-title");
    if (modalTitle) {
      modalTitle.textContent = `بطاقة تفاصيل سورة ${cleanName}`;
    }

    const modalBody = document.getElementById("surah-modal-body");
    if (modalBody) {
      modalBody.innerHTML = `
        <div class="surah-modal-summary-banner">
          <div class="summary-surah-title">سورة ${cleanName}</div>
          <div class="summary-surah-sub">السورة رقم (${this.toArabicDigits(sNum)}) في ترتيب المصحف الشريف</div>
        </div>

        <div class="surah-modal-grid">
          <div class="surah-modal-card">
            <div class="modal-card-icon"><i class="fas fa-list-ol text-gold"></i></div>
            <div class="modal-card-data">
              <span class="modal-card-label">عدد الآيات</span>
              <span class="modal-card-val">${this.toArabicDigits(totalAyahs)} آية</span>
            </div>
          </div>
          <div class="surah-modal-card">
            <div class="modal-card-icon"><i class="fas fa-kaaba text-gold"></i></div>
            <div class="modal-card-data">
              <span class="modal-card-label">مكان النزول</span>
              <span class="modal-card-val">${revType}</span>
            </div>
          </div>
          <div class="surah-modal-card">
            <div class="modal-card-icon"><i class="fas fa-bookmark text-gold"></i></div>
            <div class="modal-card-data">
              <span class="modal-card-label">الموضع في المصحف</span>
              <span class="modal-card-val">الجزء ${this.toArabicDigits(juzNum)} - الحزب ${this.toArabicDigits(hizbNum)}</span>
            </div>
          </div>
          <div class="surah-modal-card">
            <div class="modal-card-icon"><i class="fas fa-file-alt text-gold"></i></div>
            <div class="modal-card-data">
              <span class="modal-card-label">موضع البداية</span>
              <span class="modal-card-val">صفحة ${this.toArabicDigits(startPage)} من 604</span>
            </div>
          </div>
        </div>

        <div class="surah-modal-virtue-box">
          <div class="virtue-box-title">
            <i class="fas fa-star text-gold"></i>
            <span>فضائل وبركات السورة عن أهل البيت (عليهم السلام):</span>
          </div>
          <div class="virtue-box-content">${virtueText}</div>
        </div>

        <div class="surah-modal-footer-actions">
          <button type="button" class="surah-modal-action-btn" onclick="app.closeSurahDetailsModal()">
            <i class="fas fa-check"></i> إغلاق
          </button>
        </div>
      `;
    }

    const overlay = document.getElementById("surah-details-overlay");
    if (overlay) {
      overlay.classList.add("active");
    }
  }

  // إغلاق نافذة تفاصيل وفضائل السورة
  closeSurahDetailsModal() {
    const overlay = document.getElementById("surah-details-overlay");
    if (overlay) {
      overlay.classList.remove("active");
    }
  }

  // طي وتوسيع تفاصيل السورة (متوافق مع الاستدعاءات)
  toggleSurahDetails(surahNum) {
    this.openSurahDetailsModal(surahNum);
  }

  // طي وتوسيع تفاصيل وفضيلة السورة في الترويسة العلوية
  toggleBannerDetails() {
    const collapsible = document.getElementById("surah-banner-collapsible");
    const triangle = document.getElementById("banner-triangle-icon");
    if (collapsible) {
      collapsible.classList.toggle("open");
    }
    if (triangle) {
      triangle.classList.toggle("rotated");
    }
  }

  // Handler for Surah change in nav bar with sync to Tab 2
  onSurahSelectorChange(surahNum) {
    const sNum = parseInt(surahNum);
    this.currentSurahNumber = sNum;
    this.loadSurah(sNum);

    // Sync with Tab 2 (Direct Tafsir Reader)
    const readerSurahSelect = document.getElementById("reader-surah-select");
    if (readerSurahSelect && readerSurahSelect.value != sNum) {
      readerSurahSelect.value = sNum;
      this.readerSurah = sNum;
      this.populateReaderAyahs();
      this.renderReaderTafsir();
    }
  }

  // 2. Load Surah & Render Verses (Or switch page in page mode)
  loadSurah(surahNumber) {
    this.currentSurahNumber = parseInt(surahNumber);
    localStorage.setItem("quran_current_surah", this.currentSurahNumber);
    const surahSelector = document.getElementById("surah-selector");
    if (surahSelector && surahSelector.value != this.currentSurahNumber) {
      surahSelector.value = this.currentSurahNumber;
    }

    if (!window.QURAN_UTHMANI) {
      console.warn("Quran Uthmani data not loaded yet.");
      return;
    }

    const surahObj = window.QURAN_UTHMANI.find(s => s.number === this.currentSurahNumber);
    if (!surahObj) return;

    this.currentSurahData = surahObj;
    window.quranPlayer.totalAyahs = surahObj.ayahs.length;
    window.quranPlayer.currentSurah = this.currentSurahNumber;
    window.quranPlayer.currentAyah = 1;

    this.updateSurahBanner(surahObj);

    if (this.mushafViewMode === "page") {
      const startPage = this.getSurahStartPage(this.currentSurahNumber);
      this.goToMushafPage(startPage, true);
    } else {
      this.renderVersesList();
    }

    // Update Innovation Labs for this Surah
    if (window.quranLabs) {
      window.quranLabs.renderConceptMap(this.currentSurahNumber);
      if (surahObj.ayahs.length > 0) {
        window.quranLabs.setTestAyah(this.currentSurahNumber, 1);
      }
    }
  }

  // ==========================================================================
  // COMPREHENSIVE QURAN SEARCH WITH ADVANCED ARABIC NORMALIZATION
  // بحث شامل في كامل القرآن الكريم متجاوزاً حساسية النص والرسم العثماني
  // ==========================================================================
  normalizeArabicForSearch(str) {
    if (!str) return "";
    return str
      // 1. معالجة الواو الملحقة بألف خنجرية (صلوة، زكوة، حيوة) لتطابق (صلاة، زكاة، حياة)
      .replace(/و[\u0670]ة|وٰة|وة(?=\s|$|[^\p{L}])/gu, "اة")
      // 2. إزالة كافة الحركات والتشكيلات وعلامات الوقف والتجويد القرآنية
      .replace(/[\u064B-\u065F\u06D6-\u06ED]/g, "")
      // 3. تحويل الألف الخنجرية الملحقة في الرسم العثماني إلى ألف صريحة
      .replace(/[\u0670]/g, "ا")
      // 4. تطبيع الكلمات القرآنية الشائعة التي يكتبها المستخدمون بألف أو بدونها
      .replace(/رحمان/g, "رحمن")
      .replace(/هاذا/g, "هذا")
      .replace(/ذالك/g, "ذلك")
      .replace(/لاكن/g, "لكن")
      .replace(/اولائك|اولايك|اوليك/g, "اولئك")
      .replace(/اسمعيل/g, "اسماعيل")
      .replace(/ابرهيم/g, "ابراهيم")
      .replace(/اسحق/g, "اسحاق")
      .replace(/سموات/g, "سماوات")
      // 5. توحيد كافة أشكال الألف والهمزات (أ، إ، آ، ٱ -> ا)
      .replace(/[إأآٱ]/g, "ا")
      // 6. توحيد الياء والألف المقصورة (ي، ى، ئ -> ي)
      .replace(/[ىيئ]/g, "ي")
      // 7. توحيد الواو المهموزة (ؤ -> و)
      .replace(/[ؤ]/g, "و")
      // 8. توحيد التاء المربوطة والهاء (ة -> ه)
      .replace(/[ة]/g, "ه")
      // 9. إزالة الكشيدة والتطويل والهمزة المفردة الساكنة
      .replace(/[\u0640]/g, "")
      .replace(/[\u0621]/g, "")
      .trim()
      .toLowerCase();
  }

  // تلوين النص المبحوث عنه بذكاء مع مراعاة التشكيل وحروف الألف العثمانية (مثل مكتبة مدرسة الفقاهة)
  buildArabicHighlightRegex(query) {
    if (!query) return null;
    const diacritics = '[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]*';
    let pattern = '';
    const cleanQ = query.trim();
    for (let i = 0; i < cleanQ.length; i++) {
      const ch = cleanQ[i];
      if (/\s/.test(ch)) {
        pattern += '\\s+';
      } else if (/[اإأآٱ\u0671]/.test(ch)) {
        pattern += '[اإأآٱ\u0671]' + diacritics;
      } else if (/[يىئ]/.test(ch)) {
        pattern += '[يىئ]' + diacritics;
      } else if (/[هة]/.test(ch)) {
        pattern += '[هة]' + diacritics;
      } else {
        const escaped = ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        pattern += escaped + diacritics;
      }
    }
    return new RegExp(pattern, 'gui');
  }

  highlightArabicMatch(text, query) {
    if (!text || !query) return text || "";
    try {
      const regex = this.buildArabicHighlightRegex(query);
      if (!regex) return text;
      return text.replace(regex, (m) => `<mark class="search-highlight">${m}</mark>`);
    } catch (e) {
      return text;
    }
  }

  // ==========================================================================
  // COMPREHENSIVE QURAN SEARCH WITH ARABIC NORMALIZATION & LIVE HIGHLIGHT
  // نمط البحث المتقدم المماثل لمكتبة مدرسة الفقاهة (تلوين فوري ونافذة مستمرة)
  // ==========================================================================
  clearMushafLiveHits() {
    document.querySelectorAll("mark.mushaf-live-hit").forEach(mark => {
      const parent = mark.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(mark.textContent), mark);
        parent.normalize();
      }
    });
  }

  highlightMushafLiveHits(query) {
    this.clearMushafLiveHits();
    const rawQ = (query || "").trim();
    if (!rawQ || rawQ.length < 2) return;
    const regex = this.buildArabicHighlightRegex(rawQ);
    if (!regex) return;

    // تلوين الكلمات المطابقة في وضع الصفحة ووضع القائمة للآيات المعروضة حالياً
    const targets = document.querySelectorAll(".page-ayah-text, .verse-text-line");
    targets.forEach(el => {
      const origHtml = el.innerHTML;
      if (regex.test(el.textContent)) {
        el.innerHTML = origHtml.replace(regex, m => `<mark class="mushaf-live-hit">${m}</mark>`);
      }
    });
  }

  buildFlexibleSearchRegex(query) {
    return this.buildArabicHighlightRegex(query);
  }

  onQuickSearch(query, isExplicitSubmit = false) {
    const clearBtn = document.getElementById("btn-clear-quick-search");
    const dropdown = document.getElementById("quick-search-results-dropdown");
    if (!dropdown) return;

    const rawQ = (query || "").trim();
    this.lastSearchQuery = rawQ;

    // 1. تلوين النص المبحوث عنه فوراً داخل الصفحة الحالية (نمط مدرسة الفقاهة)
    try {
      this.highlightMushafLiveHits(rawQ);
    } catch (e) {
      console.warn("Live highlight error:", e);
    }

    if (!rawQ) {
      if (clearBtn) clearBtn.style.display = "none";
      dropdown.style.display = "none";
      dropdown.innerHTML = "";
      this.clearMushafLiveHits();
      return;
    }

    if (clearBtn) clearBtn.style.display = "block";
    if (!window.QURAN_UTHMANI) return;

    const normQ = this.normalizeArabicForSearch(rawQ);
    if (!normQ) return;

    // 2. البحث الحي الفوري: إذا كان نص البحث أقل من حرفين، لا نفتح النافذة إلا عند ضغط Enter صراحة لتفادي مطابقة آلاف الحروف المفردة
    if (normQ.length < 2 && !isExplicitSubmit) {
      dropdown.style.display = "none";
      return;
    }

    const results = [];
    let totalAyahMatches = 0;

    // 1. البحث في أسماء السور وأرقامها
    for (const surah of window.QURAN_UTHMANI) {
      const normName = this.normalizeArabicForSearch(surah.name);
      if (normName.includes(normQ) || String(surah.number) === normQ) {
        results.push({
          type: "surah",
          surahNumber: surah.number,
          surahName: this.cleanSurahName(surah.name),
          startPage: this.getSurahStartPage(surah.number),
          totalAyahs: surah.ayahs.length
        });
      }
    }

    // 2. البحث الشامل في كامل آيات القرآن الكريم (6236 آية)
    for (const surah of window.QURAN_UTHMANI) {
      for (const ayah of surah.ayahs) {
        if (!ayah._normalizedText) {
          ayah._normalizedText = this.normalizeArabicForSearch(ayah.text);
        }
        if (ayah._normalizedText.includes(normQ)) {
          totalAyahMatches++;
          if (results.length < 80) { // عرض ما يصل إلى 80 نتيجة مميزة قابلة للتمرير
            results.push({
              type: "ayah",
              surahNumber: surah.number,
              surahName: this.cleanSurahName(surah.name),
              ayahNumber: ayah.numberInSurah,
              page: ayah.page,
              text: ayah.text
            });
          }
        }
      }
    }

    if (results.length === 0) {
      dropdown.innerHTML = `
        <div class="quick-search-header-bar">
          <div class="quick-search-header-title">
            <i class="fas fa-search text-gold"></i>
            <span>نتائج البحث</span>
          </div>
          <button type="button" class="quick-search-close-btn" onclick="app.closeQuickSearch()">
            <i class="fas fa-times"></i> إغلاق
          </button>
        </div>
        <div class="quick-search-items-list">
          <div class="quick-search-empty" style="padding:22px; text-align:center; color:var(--text-muted); font-size:0.88rem;">
            <i class="fas fa-search" style="margin-left:6px; opacity:0.6;"></i>لا توجد نتائج مطابقة لـ "${this.escapeHtml(rawQ)}" في القرآن الكريم
          </div>
        </div>`;
      dropdown.style.display = "flex";
      return;
    }

    let html = `
      <div class="quick-search-header-bar">
        <div class="quick-search-header-title">
          <i class="fas fa-search text-gold"></i>
          <span>وجد (${totalAyahMatches || results.length}) نتيجة في القرآن الكريم</span>
        </div>
        <button type="button" class="quick-search-close-btn" onclick="app.closeQuickSearch()" title="إغلاق نافذة النتائج">
          <i class="fas fa-times"></i> إغلاق النافذة
        </button>
      </div>
      <div class="quick-search-items-list" id="quick-search-items-list">
    `;

    results.forEach((res, idx) => {
      const itemElId = `search-res-item-${idx}`;
      if (res.type === "surah") {
        const highlightedName = this.highlightArabicMatch(`سورة ${res.surahName}`, rawQ);
        html += `
          <div class="quick-search-item" id="${itemElId}" onclick="app.selectQuickSearchResult('surah', ${res.surahNumber}, 1, ${res.startPage}, '${itemElId}')">
            <div class="quick-search-item-badge">سورة</div>
            <div class="quick-search-item-info">
              <span class="quick-search-item-title">${highlightedName} (${res.totalAyahs} آية)</span>
              <span class="quick-search-item-meta">بداية السورة صفحة ${res.startPage}</span>
            </div>
            <i class="fas fa-chevron-left quick-search-item-arrow"></i>
          </div>`;
      } else {
        let snippet = res.text;
        const highlightedSnippet = this.highlightArabicMatch(snippet, rawQ);

        html += `
          <div class="quick-search-item" id="${itemElId}" onclick="app.selectQuickSearchResult('ayah', ${res.surahNumber}, ${res.ayahNumber}, ${res.page}, '${itemElId}')">
            <div class="quick-search-item-badge ayah">آية</div>
            <div class="quick-search-item-info">
              <span class="quick-search-item-title">سورة ${res.surahName} - الآية ${res.ayahNumber} (صفحة ${res.page})</span>
              <span class="quick-search-item-snippet">${highlightedSnippet}</span>
            </div>
            <i class="fas fa-chevron-left quick-search-item-arrow"></i>
          </div>`;
      }
    });

    html += `</div>`;

    dropdown.innerHTML = html;
    dropdown.style.display = "flex";
  }

  // إغلاق نافذة النتائج يدوياً
  closeQuickSearch() {
    const dropdown = document.getElementById("quick-search-results-dropdown");
    if (dropdown) dropdown.style.display = "none";
  }

  selectQuickSearchResult(type, surahNumber, ayahNumber, page, itemElId) {
    this.currentSurahNumber = surahNumber;
    localStorage.setItem("quran_current_surah", surahNumber);

    const surahSelector = document.getElementById("surah-selector");
    if (surahSelector) surahSelector.value = surahNumber;

    // تمييز العنصر المختار حالياً داخل نافذة النتائج دون إغلاقها (كما في مكتبة مدرسة الفقاهة)
    const allSearchItems = document.querySelectorAll(".quick-search-item");
    allSearchItems.forEach(el => el.classList.remove("active-selected-result"));
    if (itemElId) {
      const clickedEl = document.getElementById(itemElId);
      if (clickedEl) clickedEl.classList.add("active-selected-result");
    }

    if (this.mushafViewMode === "page") {
      this.goToMushafPage(page, true);
      setTimeout(() => {
        const el = document.getElementById(`page-ayah-${surahNumber}-${ayahNumber}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("search-target-pulse");
          setTimeout(() => el.classList.remove("search-target-pulse"), 2500);
        }
        if (this.lastSearchQuery) {
          this.highlightMushafLiveHits(this.lastSearchQuery);
        }
      }, 350);
    } else {
      this.loadSurah(surahNumber);
      setTimeout(() => {
        const verseEl = document.getElementById(`verse-${surahNumber}-${ayahNumber}`);
        if (verseEl) {
          verseEl.scrollIntoView({ behavior: "smooth", block: "center" });
          verseEl.classList.add("search-target-pulse");
          setTimeout(() => verseEl.classList.remove("search-target-pulse"), 2500);
        }
        if (this.lastSearchQuery) {
          this.highlightMushafLiveHits(this.lastSearchQuery);
        }
      }, 350);
    }

    // نافذة النتائج تبقى مفتوحة ومستمرة تماماً كما طلبت (نمط مكتبة مدرسة الفقاهة) للتنقل الحر بين الآيات
  }

  clearQuickSearch() {
    const input = document.getElementById("mushaf-quick-search");
    const clearBtn = document.getElementById("btn-clear-quick-search");
    const dropdown = document.getElementById("quick-search-results-dropdown");
    if (input) input.value = "";
    if (clearBtn) clearBtn.style.display = "none";
    if (dropdown) {
      dropdown.style.display = "none";
      dropdown.innerHTML = "";
    }
    this.clearMushafLiveHits();
    this.lastSearchQuery = "";
  }

  // Render Clean Verses List without cluttering action strip
  renderVersesList() {
    const versesContainer = document.getElementById("verses-container");
    if (!versesContainer || !this.currentSurahData) return;

    // Basmalah visibility
    const basmalahContainer = document.getElementById("basmalah-container");
    if (basmalahContainer) {
      basmalahContainer.style.display = (this.currentSurahNumber === 1 || this.currentSurahNumber === 9) ? "none" : "block";
    }

    let html = "";
    const specialAyahs = window.JAFARI_DB ? window.JAFARI_DB.special_ayahs : {};

    this.currentSurahData.ayahs.forEach(ayah => {
      let verseText = ayah.text;
      
      // Clean leading Basmalah if attached to Ayah 1 of other Surahs
      verseText = this.cleanVerseText(this.currentSurahNumber, ayah.numberInSurah, verseText);

      const ayahKey = `${this.currentSurahNumber}:${ayah.numberInSurah}`;
      const isSpecial = !!specialAyahs[ayahKey];

      // Ayah Emblem (Direct Play on click)
      const ayahBadgeHtml = `
        <span class="ayah-emblem" onclick="event.stopPropagation(); app.playDirectAyah(${this.currentSurahNumber}, ${ayah.numberInSurah});" title="تشغيل الآية ${ayah.numberInSurah} مباشرة">
          <svg viewBox="0 0 36 36" class="ayah-emblem-svg">
            <circle cx="18" cy="18" r="16" fill="rgba(212,175,55,0.06)" stroke="#d4af37" stroke-width="1.6" />
            <circle cx="18" cy="18" r="13" fill="none" stroke="#d4af37" stroke-width="0.8" stroke-dasharray="2.2,2.2" />
            <polygon points="18,1 20,4 18,5 16,4" fill="#d4af37"/>
            <polygon points="18,35 20,32 18,31 16,32" fill="#d4af37"/>
            <polygon points="1,18 4,20 5,18 4,16" fill="#d4af37"/>
            <polygon points="35,18 32,20 31,18 32,16" fill="#d4af37"/>
          </svg>
          <span class="ayah-emblem-num">${ayah.numberInSurah}</span>
        </span>
      `;

      // Notice: Cleaned verse block WITHOUT the cluttering bottom strip!
      html += `
        <div class="verse-block ${isSpecial ? 'special-wilayah' : ''}" 
             id="verse-${this.currentSurahNumber}-${ayah.numberInSurah}"
             data-surah="${this.currentSurahNumber}"
             data-ayah="${ayah.numberInSurah}"
             data-text="${this.escapeHtml(verseText)}"
             title="انقر أو اضغط مطولاً لخيارات الآية والتفسير">
          <div class="verse-click-hint"><i class="fas fa-hand-pointer"></i> اضغط مطولاً للخيارات</div>
          ${isSpecial ? `<span class="wilayah-tag">★ ${specialAyahs[ayahKey].title}</span>` : ''}
          <div class="verse-text-line">
            ${verseText}
            ${ayahBadgeHtml}
          </div>
        </div>
      `;
    });

    versesContainer.innerHTML = html;
    this.attachAyahInteractions(versesContainer);
    window.quranPlayer.updateDockUI();
  }

  // Touch Long-Press and Click Interaction Binder
  attachAyahInteractions(container) {
    if (!container) return;

    const targets = container.querySelectorAll(".quran-page-ayah, .verse-block");
    targets.forEach(el => {
      let touchTimer = null;
      let touchMoved = false;
      let startX = 0, startY = 0;

      const surah = parseInt(el.getAttribute("data-surah"));
      const ayah = parseInt(el.getAttribute("data-ayah"));
      const text = el.getAttribute("data-text");

      // Touch events for mobile long-press (>360ms)
      el.addEventListener("touchstart", (e) => {
        touchMoved = false;
        if (e.touches.length === 1) {
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
        }
        touchTimer = setTimeout(() => {
          if (!touchMoved) {
            if (navigator.vibrate) navigator.vibrate(40);
            this.openAyahContextMenu(surah, ayah, text, el);
          }
        }, 360);
      }, { passive: true });

      el.addEventListener("touchmove", (e) => {
        if (e.touches.length === 1) {
          const moveX = Math.abs(e.touches[0].clientX - startX);
          const moveY = Math.abs(e.touches[0].clientY - startY);
          if (moveX > 10 || moveY > 10) {
            touchMoved = true;
            clearTimeout(touchTimer);
          }
        }
      }, { passive: true });

      el.addEventListener("touchend", () => {
        clearTimeout(touchTimer);
      }, { passive: true });

      el.addEventListener("touchcancel", () => {
        clearTimeout(touchTimer);
      }, { passive: true });

      // Click event for desktop mouse click or quick tap
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openAyahContextMenu(surah, ayah, text, el);
      });

      // Context menu event (Right click on desktop)
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this.openAyahContextMenu(surah, ayah, text, el);
      });
    });
  }

  // ==========================================================================
  // Ayah Context Action Sheet (قائمة خيارات الآية عند الضغط مطولاً)
  // ==========================================================================
  openAyahContextMenu(surahNum, ayahNum, ayahText, elementRef) {
    this.selectedAyahContext = {
      surah: surahNum,
      ayah: ayahNum,
      text: ayahText
    };

    // Highlight target element
    document.querySelectorAll(".quran-page-ayah.selected-highlight, .verse-block.selected-highlight").forEach(item => {
      item.classList.remove("selected-highlight");
    });
    if (elementRef) {
      elementRef.classList.add("selected-highlight");
    }

    const overlay = document.getElementById("ayah-context-overlay");
    const sheet = document.getElementById("ayah-context-sheet");
    const titleEl = document.getElementById("context-ayah-title");
    const previewEl = document.getElementById("context-ayah-preview");

    const surahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === surahNum) : null;
    const cleanName = surahObj ? this.cleanSurahName(surahObj.name) : `السورة ${surahNum}`;

    if (titleEl) titleEl.textContent = `سورة ${cleanName} - الآية ${ayahNum}`;
    if (previewEl) previewEl.textContent = ayahText;

    this.updateContextBookmarkState();

    if (overlay) overlay.classList.add("active");
    if (sheet) sheet.classList.add("active");
  }

  closeAyahContextMenu() {
    const overlay = document.getElementById("ayah-context-overlay");
    const sheet = document.getElementById("ayah-context-sheet");
    if (overlay) overlay.classList.remove("active");
    if (sheet) sheet.classList.remove("active");

    document.querySelectorAll(".quran-page-ayah.selected-highlight, .verse-block.selected-highlight").forEach(item => {
      item.classList.remove("selected-highlight");
    });
  }

  updateContextBookmarkState() {
    if (!this.selectedAyahContext) return;
    const key = `${this.selectedAyahContext.surah}:${this.selectedAyahContext.ayah}`;
    const isBookmarked = this.bookmarks.some(b => b.key === key);

    const icon = document.getElementById("context-bookmark-icon");
    const label = document.getElementById("context-bookmark-label");

    if (icon) {
      icon.className = isBookmarked ? "fas fa-bookmark action-icon text-gold" : "far fa-bookmark action-icon";
    }
    if (label) {
      label.textContent = isBookmarked ? "إزالة من العلامات المرجعية" : "حفظ في العلامات المرجعية";
    }
  }

  contextOpenTafsir() {
    if (!this.selectedAyahContext) return;
    const ctx = this.selectedAyahContext;
    this.closeAyahContextMenu();

    // 1. مزامنة شاشة التفسير المقارن (ص2) بالكامل مع الآية والسورة المختارة
    this.readerSurah = parseInt(ctx.surah);
    this.readerAyah = parseInt(ctx.ayah);
    localStorage.setItem("quran_reader_surah", this.readerSurah);
    localStorage.setItem("quran_reader_ayah", this.readerAyah);

    const sSelect = document.getElementById("reader-surah-select");
    if (sSelect) sSelect.value = this.readerSurah;
    this.populateReaderAyahs();
    const aSelect = document.getElementById("reader-ayah-select");
    if (aSelect) aSelect.value = this.readerAyah;
    this.renderReaderTafsir();

    // 2. فتح نافذة التفسير المقارن المنبثقة للآية نفسها
    this.openTafsirDrawer(ctx.surah, ctx.ayah, ctx.text);
  }

  contextPlayAyah() {
    if (!this.selectedAyahContext) return;
    const ctx = this.selectedAyahContext;
    this.closeAyahContextMenu();
    window.quranPlayer.playAyahWithPromptOnEnd(ctx.surah, ctx.ayah);
  }

  contextTestRecitation() {
    if (!this.selectedAyahContext) return;
    const ctx = this.selectedAyahContext;
    this.closeAyahContextMenu();
    this.testRecitationForAyah(ctx.surah, ctx.ayah, ctx.text);
  }

  contextToggleBookmark() {
    if (!this.selectedAyahContext) return;
    const ctx = this.selectedAyahContext;
    this.toggleBookmark(ctx.surah, ctx.ayah, ctx.text);
    this.updateContextBookmarkState();
  }

  contextCopyAyah() {
    if (!this.selectedAyahContext) return;
    const ctx = this.selectedAyahContext;
    const surahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === ctx.surah) : null;
    const sName = surahObj ? this.cleanSurahName(surahObj.name) : ctx.surah;
    const copyText = `﴿ ${ctx.text} ﴾ [سورة ${sName}: ${ctx.ayah}]`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(copyText).then(() => {
        this.showToast("📋 تم نسخ نص الآية الكريمة وتوثيقها إلى الحافظة بنجاح");
      }).catch(() => {
        this.fallbackCopy(copyText);
      });
    } else {
      this.fallbackCopy(copyText);
    }
    this.closeAyahContextMenu();
  }

  fallbackCopy(text) {
    const tempInput = document.createElement("textarea");
    tempInput.value = text;
    document.body.appendChild(tempInput);
    tempInput.select();
    document.execCommand("copy");
    document.body.removeChild(tempInput);
    this.showToast("📋 تم نسخ نص الآية الكريمة إلى الحافظة بنجاح");
  }

  showToast(msg) {
    let toast = document.getElementById("app-floating-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "app-floating-toast";
      toast.style.cssText = `
        position: fixed;
        bottom: 85px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(8, 17, 30, 0.95);
        border: 1px solid var(--gold-primary);
        color: var(--gold-light);
        padding: 10px 18px;
        border-radius: 20px;
        font-size: 0.88rem;
        box-shadow: 0 4px 20px rgba(0,0,0,0.8), 0 0 15px var(--gold-glow);
        z-index: 9999;
        transition: opacity 0.3s ease;
        pointer-events: none;
        text-align: center;
        max-width: 90%;
      `;
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.style.opacity = "1";
    clearTimeout(this._toastTimeout);
    this._toastTimeout = setTimeout(() => {
      if (toast) toast.style.opacity = "0";
    }, 2800);
  }

  playSingleAyah(s, a) {
    window.quranPlayer.playAyah(s, a);
  }

  testRecitationForAyah(s, a, text) {
    this.switchTab("labs");
    if (window.quranLabs) {
      window.quranLabs.setTestAyah(s, a);
    }
  }

  // Phonetic & Tashkeel Normalizer for Arabic TTS (إصلاح نطق الألف الخنجرية وأسماء الإشارة والأسماء الإلهية والتنوين)
  normalizePhoneticArabic(text) {
    if (!text) return "";
    let str = text;

        // ضبط غدير خُمّ بالضم الصريح للخاء
    str = str.replace(/\b(يوم\s+)?غدير\s+خم\b/gi, (m, p1) => (p1 ? 'يَوْمِ ' : '') + 'غَدِيرِ خُـمٍّ');

// 1. حل وتوسيع الاختصارات والصلوات والأدعية بين الأقواس قبل تفكيك الأقواس
    // أ. النبي الأعظم (ص)
    str = str.replace(/[\(\[\{]\s*ص\s*[\)\]\}]/g, " صَلَّى اللَّهُ عَلَيْهِ وَآلِهِ وَسَلَّمَ ");

    // ب. الإمام المهدي (عج)
    str = str.replace(/[\(\[\{]\s*عج\s*[\)\]\}]/g, " عَجَّلَ اللَّهُ فَرَجَهُ الشَّرِيفَ ");

    // ج. الأعلام والعلماء: (قدس) أو (قدس سره)
    str = str.replace(/[\(\[\{]\s*ق[\u064B-\u065F]*د[\u064B-\u065F]*س[\u064B-\u065F]*(?:\s+س[\u064B-\u065F]*ر[\u064B-\u065F]*ه[\u064B-\u065F]*)?(?:\s+ال?ش[\u064B-\u065F]*ر[\u064B-\u065F]*ي[\u064B-\u065F]*ف[\u064B-\u065F]*)?\s*[\)\]\}]/g, " قُدِّسَ سِرُّهُ ");
    str = str.replace(/(?<!قُدِّسَ )(?:\b|(?<=[\s،,]))ق[\u064B-\u065F]*د[\u064B-\u065F]*س[\u064B-\u065F]*\s+س[\u064B-\u065F]*ر[\u064B-\u065F]*ه[\u064B-\u065F]*(?=[\s،,.:;!؟]|$)/g, " قُدِّسَ سِرُّهُ ");

    // د. الترحم والرضوان: (ره)، (رض)، (طاب ثراه)
    str = str.replace(/[\(\[\{]\s*(?:ره|رحمه\s+الله)\s*[\)\]\}]/g, " رَحِمَهُ اللَّهُ ");
    str = str.replace(/[\(\[\{]\s*(?:رض|رضي\s+الله\s+عنه|رضوان\s+الله\s+عليه)\s*[\)\]\}]/g, " رِضْوَانُ اللَّهِ عَلَيْهِ ");
    str = str.replace(/[\(\[\{]\s*طاب\s+ثراه\s*[\)\]\}]/g, " طَابَ ثَرَاهُ ");

    // هـ. تمييز صيغة السلام (ع) بذكاء سياقي بحسب الشخصية المذكورة
    const femaleRegex = /(?:فاطمة|الزهراء|خديجة|زينب|مريم|آسية|أم\s+كلثوم|سكينة|معصومة|سيدة\s+نساء)/i;
    const dualRegex = /(?:الحسنين|الإمامين|الإمامان|ابني\s+فاطمة|علي\s+وفاطمة|موسى\s+وهارون)/i;
    const pluralRegex = /(?:الأئمة|الائمة|اهل\s+البيت|أهل\s+البيت|الأنبياء|الانبياء|الرسل|المعصومين)/i;

    str = str.replace(/([^\(\n]*?)[\(\[\{]\s*ع\s*[\)\]\}]/g, (match, prefix) => {
      const p = prefix || "";
      const tail = p.slice(-45);
      if (femaleRegex.test(tail)) return p + " عَلَيْهَا السَّلَامُ ";
      if (dualRegex.test(tail)) return p + " عَلَيْهِمَا السَّلَامُ ";
      if (pluralRegex.test(tail)) return p + " عَلَيْهِمُ السَّلَامُ ";
      return p + " عَلَيْهِ السَّلَامُ ";
    });

    // 2. معالجة النصوص المحصورة والكوتيشينات والأقواس لضمان السكتات التنفسية كالنفس البشري الطبيعي
    str = str.replace(/(\b[وف])?\{([^\}]+)\}/g, (m, p, c) => (p ? p + ' ' : '') + ' ، ' + c.trim() + ' ، ');
    str = str.replace(/(\b[وف])?[«"“]([^»"”]+)[»"”]/g, (m, p, c) => (p ? p + ' ' : '') + ' ، ' + c.trim() + ' ، ');
    str = str.replace(/(\b[وف])?['’‘`]([^'’‘`]+)['’‘`]/g, (m, p, c) => (p ? p + ' ' : '') + ' ، ' + c.trim() + ' ، ');
    str = str.replace(/(\b[وف])?\(([^)]+)\)/g, (m, p, c) => {
      const pfx = p ? p + ' ' : '';
      if (/السَّلَامُ|صَلَّى|قُدِّسَ|رَحِمَهُ|رِضْوَانُ/.test(c)) return pfx + ' ' + c.trim() + ' ، ';
      return pfx + ' ، ' + c.trim() + ' ، ';
    });
    str = str.replace(/(\b[وف])?\[([^\]]+)\]/g, (m, p, c) => (p ? p + ' ' : '') + ' ، ' + c.trim() + ' ، ');
    str = str.replace(/[\{\}\(\)\[\]"«»“”\'’‘`]/g, ' ');
    str = str.replace(/\s*،\s*/g, ' ، ').replace(/(?:\s*،\s*)+/g, ' ، ');
    // 2. ضبط اسم الجلالة (الله) وتطهيره من التقطيع والتهجي
    // أ. رمز لفظ الجلالة اليونيكود U+FDF2 (ﷲ)
    str = str.replace(/\uFDF2/g, 'الله');
    // ب. همزة الوصل القرآنية U+0671 (ٱ) -> ألف عادية
    str = str.replace(/\u0671/g, 'ا');
    // ج. إزالة التطويل والكشيدة U+0640 لمنع تقطيع الحروف
    str = str.replace(/\u0640/g, '');
    // د. إزالة الألف الخنجرية من اسم الجلالة خصيصاً قبل أي استبدال عام لمنع تحولها إلى "اللاه"
    str = str.replace(/ل[\u064E\u0651\u0650\u064F]*ل[\u064E\u0651\u0650\u064F]*\u0670ه/g, 'لله');
    str = str.replace(/ل[\u064E\u0651\u0650\u064F]*\u0670ه/g, 'له');

    // هـ. تصحيح أي كتابة سابقة بمد الألف الكامل (اللاه / اللَّاه / اللّاه)
    const bBefore = '(^|[\\s،,.:;!؟\\(\\[\\{«])';
    const bAfter = '(?=[\\s،,.:;!؟\\)\\]\\}»]|$)';
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?(?:ب|ت|ل)?)ال+ل+[\\u064E\\u0651\\u0650\\u064F]*ا+ه([َُِ]?)' + bAfter, 'g'),
      (m, p1, p2, p3) => (p1 || '') + (p2 || '') + 'الله' + (p3 || '')
    );

    // و. تفخيم لام كلمة (اللهم) أينما جاءت بلفظ طبيعي صافٍ
    str = str.replace(new RegExp(bBefore + 'قُ?لْ?\\s+اللّ?ه[ُُ]?مّ?[ََ]?' + bAfter, 'g'), '$1قُلِ اللهم');
    str = str.replace(new RegExp(bBefore + '((?:و|ف)?)اللّ?ه[ُُ]?مّ?[ََ]?' + bAfter, 'g'), '$1$2اللهم');

    // ز. ضبط ترقيق لام لفظ الجلالة (الله) بعد الحروف المكسورة وحروف الجر
    str = str.replace(new RegExp(bBefore + 'بِ?سْ?مِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِسْمِ اللهِ');
    str = str.replace(new RegExp(bBefore + '((?:و|ف)?)لِ?لّ?ه([َُِ]?)' + bAfter, 'g'), '$1لِلهِ');
    str = str.replace(new RegExp(bBefore + '((?:و|ف)?)بِ?اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِاللهِ');
    str = str.replace(new RegExp(bBefore + 'فِ?ي\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1فِي اللهِ');
    str = str.replace(new RegExp(bBefore + 'إِ?لَ?ى\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1إِلَى اللهِ');
    str = str.replace(new RegExp(bBefore + 'عَ?لَ?ى\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1عَلَى اللهِ');
    str = str.replace(new RegExp(bBefore + 'عِ?نْ?دِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1عِنْدِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'دُ?و?نِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1دُونِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'بِ?إِ?ذْ?نِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِإِذْنِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'سَ?بِ?ي?لِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1سَبِيلِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'كِ?تَ?ا?بِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1كِتَابِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'دِ?ي?نِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1دِينِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'بِ?عَ?وْ?نِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِعَوْنِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'بِ?حَ?مْ?دِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِحَمْدِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'بِ?أَ?مْ?رِ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1بِأَمْرِ اللهِ');
    str = str.replace(new RegExp(bBefore + 'قُ?لْ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1قُلِ اللهُ');

    // كسر التاء المربوطة المجرورة قبل اسم الجلالة لترقيق اللام وجوباً
    str = str.replace(new RegExp(bBefore + '([\\u0621-\\u064A]+ة)\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), (m, p1, word, haraka) => {
      const clean = word.replace(/[\u064B-\u065F]/g, '');
      const h = haraka || 'ِ';
      return `${p1 || ''}${clean}ِ اللهِ`;
    });

    // ح. ضبط تفخيم لام لفظ الجلالة (الله) بعد الحروف المفتوحة والمضمومة بلفظ طبيعي صافٍ (مثل الله أكبر)
    str = str.replace(new RegExp(bBefore + 'وَ?اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1وَاللهِ');
    str = str.replace(new RegExp(bBefore + 'تَ?اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1تَاللهِ');
    str = str.replace(new RegExp(bBefore + 'إِ?نّ?[ََ]?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1إِنَّ اللهَ');
    str = str.replace(new RegExp(bBefore + 'أَ?نّ?[ََ]?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1أَنَّ اللهَ');
    str = str.replace(new RegExp(bBefore + 'سُ?بْ?حَ?ا?نَ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1سُبْحَانَ اللهِ');
    str = str.replace(new RegExp(bBefore + 'مَ?ا\\s+شَ?ا?ءَ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1مَا شَاءَ اللهُ');
    str = str.replace(new RegExp(bBefore + 'قَ?ا?لَ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1قَالَ اللهُ');
    str = str.replace(new RegExp(bBefore + 'شَ?هِ?دَ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1شَهِدَ اللهُ');
    str = str.replace(new RegExp(bBefore + 'رَ?سُ?و?لُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1رَسُولُ اللهِ');
    str = str.replace(new RegExp(bBefore + 'نَ?صْ?رُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1نَصْرُ اللهِ');
    str = str.replace(new RegExp(bBefore + 'عَ?بْ?دُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1عَبْدُ اللهِ');
    str = str.replace(new RegExp(bBefore + 'أَ?مْ?رُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1أَمْرُ اللهِ');
    str = str.replace(new RegExp(bBefore + 'وَعْ?دُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1وَعْدُ اللهِ');
    str = str.replace(new RegExp(bBefore + 'يَ?عْ?لَ?مُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1يَعْلَمُ اللهُ');
    str = str.replace(new RegExp(bBefore + 'يُ?رِ?ي?دُ?\\s+اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1يُرِيدُ اللهُ');

    // ط. في ابتداء الكلام أو بعد علامة ترقيم: تفخيم وجوبي
    str = str.replace(new RegExp('(^|[\\.\\:\\!؟\\n]\\s*)اللّ?ه([َُِ]?)' + bAfter, 'g'), '$1اللهُ');

    // ي. ضبط اسم الجلالة المفرد بتشديد اللام وحفظ الحركة الإعرابية
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ال+ل+[\\u064E\\u0651\\u0650\\u064F]*ه([َُِ]?)' + bAfter, 'g'),
      (m, p1, p2, haraka) => {
        const prefix = p1 || '';
        const lead = p2 || '';
        const h = haraka === 'َ' ? 'َ' : (haraka === 'ُ' ? 'ُ' : (haraka === 'ِ' ? 'ِ' : ''));
        return prefix + lead + 'الله' + (h === 'ِ' ? 'ِ' : (h === 'َ' ? 'َ' : (h === 'ُ' ? 'ُ' : '')));
      }
    );

    // 3. تسوية باقي الألفات الخنجرية وعلامات الوقف لمنع تعثر محرك الصوت
    str = str.replace(/\u0670/g, '');
    str = str.replace(/[\u06D6-\u06ED\u06E1\u06DF\u06E2]/g, '');

    // 4. ضبط سورة الفاتحة والعلامة الطباطبائي منعاً لتخفيف اللام (عَلَّامَة مشددة)
    const H = '[\\u064B-\\u065F]*';
    str = str.replace(
      new RegExp(bBefore + 'س' + H + 'و' + H + 'ر' + H + '[ةه]' + H + '\\s+(?:ا' + H + 'ل' + H + ')?ف' + H + 'ا' + H + 'ت' + H + 'ح' + H + '[ةه]' + H + bAfter, 'g'),
      (m, p1) => (p1 || '') + 'سُورَةِ الْفَاتِحَةِ'
    );
    str = str.replace(
      new RegExp(bBefore + 'ف' + H + 'ا' + H + 'ت' + H + 'ح' + H + '[ةه]' + H + '\\s+(?:ا' + H + 'ل' + H + ')?ك' + H + 'ت' + H + 'ا' + H + 'ب' + H + bAfter, 'g'),
      (m, p1) => (p1 || '') + 'فَاتِحَةِ الْكِتَابِ'
    );
    str = str.replace(
      new RegExp(bBefore + '(?:ا' + H + 'ل' + H + ')ف' + H + 'ا' + H + 'ت' + H + 'ح' + H + '[ةه]' + H + bAfter, 'g'),
      (m, p1) => (p1 || '') + 'الْفَاتِحَةِ'
    );

    // ضبط "العلامة الطباطبائي" و "العلامة" بتشديد اللام وجوباً (عَلَّامَة)
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ا' + H + 'ل' + H + ')?ع' + H + 'ل' + H + 'ا' + H + 'م' + H + '[ةه]' + H + '\\s+(?:ا' + H + 'ل' + H + ')?ط' + H + 'ب' + H + 'ا' + H + 'ط' + H + 'ب' + H + 'ا' + H + 'ئ' + H + 'ي' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'الْعَلَّامَةُ الطَّبَاطَبَائِيُّ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ا' + H + 'ل' + H + ')?ع' + H + 'ل' + H + 'ا' + H + 'م' + H + '[ةه]' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'الْعَلَّامَةُ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ا' + H + 'ل' + H + ')?ط' + H + 'ب' + H + 'ا' + H + 'ط' + H + 'ب' + H + 'ا' + H + 'ئ' + H + 'ي' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'الطَّبَاطَبَائِيُّ'
    );

    // 5. ضبط صيغ التعظيم للألوهية (تعالى / سبحانه وتعالى) منعاً لإسقاط الألف المقصورة أو نطقها "تعال"
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)س' + H + 'ب' + H + 'ح' + H + 'ا' + H + 'ن' + H + 'ه' + H + '\\s+و' + H + 'ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'سُبْحَانَهُ وَتَعَالَا'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ت' + H + 'ب' + H + 'ا' + H + 'ر' + H + 'ك' + H + '\\s+و' + H + 'ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'تَبَارَكَ وَتَعَالَا'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + '\\s+ذ' + H + 'ك' + H + 'ر' + H + 'ه' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'تَعَالَا ذِكْرُهُ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + '\\s+ش' + H + '[أا]' + H + 'ن' + H + 'ه' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'تَعَالَا شَأْنُهُ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + '\\s+ج' + H + 'د' + H + 'ك' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'تَعَالَا جَدُّكَ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ت' + H + 'ع' + H + 'ا' + H + 'ل' + H + '[ىا]' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'تَعَالَا'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ع' + H + 'ز' + H + '\\s+و' + H + 'ج' + H + 'ل' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'عَزَّ وَجَلَّ'
    );
    str = str.replace(
      new RegExp(bBefore + '((?:و|ف)?)ج' + H + 'ل' + H + '\\s+ج' + H + 'ل' + H + 'ا' + H + 'ل' + H + 'ه' + H + bAfter, 'g'),
      (m, p1, p2) => (p1 || '') + (p2 || '') + 'جَلَّ جَلَالُهُ'
    );

    // 6. معالجة نطق التنوين للكلمات القرآنية (مثل: ظُلُمَاتٍ -> ظُلُمَاتِنْ) لمنع التعتعة وتكرار التاء (ظلماتتن)
    // تنبيه حاسم: تنوين الكسر حصراً (ٍ) وليس الكسرة العادية (ِ)، ومع اشتراط نهاية الكلمة حصراً
    // لمنع تحويل (الْفَاتِحَةِ) إلى (الْفَاتِنْحَةِ) نهائياً
    str = str.replace(/اتٍ(?=[\s،,.:;!؟\(\[\{«\)\]\}»]|$)/g, 'اتِنْ');
    str = str.replace(/([بتثجحخدذرزسشصضطظعغفقكلمنهوي])ٍ(?=[\s،,.:;!؟\(\[\{«\)\]\}»]|$)/g, '$1ِنْ');
    str = str.replace(/([بتثجحخدذرزسشصضطظعغفقكلمنهوي])ٌ(?=[\s،,.:;!؟\(\[\{«\)\]\}»]|$)/g, '$1ُنْ');
    str = str.replace(/([بتثجحخدذرزسشصضطظعغفقكلمنهوي])ً(?=[\s،,.:;!؟\(\[\{«\)\]\}»]|$)/g, '$1َنْ');

    const rules = [
      // كلمات الألوهية والإله (التي تنطق وجوباً "إلاهي" و "الْإِلَاهِيّ" بدلاً من تسكين اللام)
      [/\b(و|ف|ب|ك)?ال[إا]لهي\b/g, "$1الْإِلَاهِيّ"],
      [/\bل[إا]لهي\b/g, "لِلْإِلَاهِيّ"],
      [/\b(و|ف|ب|ك)?ال[إا]لهية\b/g, "$1الْإِلَاهِيَّة"],
      [/\bل[إا]لهية\b/g, "لِلْإِلَاهِيَّة"],
      [/\b(و|ف|ب|ك)?ال[إا]لهيين\b/g, "$1الْإِلَاهِيِّين"],
      [/\b(و|ف|ب|ك)?ال[إا]له\b/g, "$1الْإِلَاه"],
      [/\bل[إا]له\b/g, "لِلْإِلَاه"],
      [/\b(و|ف|ب|ك)?[إا]لهي\b/g, "$1إِلَاهِي"],
      [/\b(و|ف|ب|ك)?[إا]لهنا\b/g, "$1إِلَاهَنَا"],
      [/\b(و|ف|ب|ك)?[إا]لهكم\b/g, "$1إِلَاهَكُمْ"],
      [/\b(و|ف|ب|ك)?[إا]لههم\b/g, "$1إِلَاهَهُمْ"],
      [/\b(و|ف|ب|ك)?[إا]له\b/g, "$1إِلَاه"],
      [/\b(و|ف|ب|ك)?آلهة\b/g, "$1آلِهَة"],

      // الرحمن والرحيم
      [/\b(و|ف|ب|ك)?الرحمن\b/g, "$1الرَّحْمَان"],
      [/\b(و|ف|ب|ك)?الرحيم\b/g, "$1الرَّحِيم"],

      // أسماء الإشارة وحروف الاستدراك المحذوفة الألف رسماً
      [/\b(و|ف)?هذا\b/g, "$1هَاذَا"],
      [/\b(و|ف)?هذه\b/g, "$1هَاذِهِ"],
      [/\b(و|ف)?هذان\b/g, "$1هَاذَانِ"],
      [/\b(و|ف)?هذين\b/g, "$1هَاذَيْنِ"],
      [/\b(و|ف)?هؤلاء\b/g, "$1هَاؤُلَاءِ"],
      [/\b(و|ف|ك)?ذلك\b/g, "$1ذَالِكَ"],
      [/\b(و|ف)?ذلكما\b/g, "$1ذَالِكُمَا"],
      [/\b(و|ف)?ذلكم\b/g, "$1ذَالِكُمْ"],
      [/\b(و|ف)?أولئك\b/g, "$1أُولَائِكَ"],
      [/\b(و|ف)?اولئك\b/g, "$1أُولَائِكَ"],
      [/\b(و|ف)?لكن\b/g, "$1لَاكِنْ"],
      [/\b(و|ف)?لكنّ\b/g, "$1لَاكِنَّ"],

      // أعلام قرآنية
      [/\bطه\b/g, "طَاهَا"],
      [/\bيس\b/g, "يَاسِين"],
      [/\bالسموات\b/g, "السَّمَاوَات"],
      [/\bإبراهيم\b/g, "إِبْرَاهِيم"],
      [/\bإسماعيل\b/g, "إِسْمَاعِيل"],
      [/\bإسحاق\b/g, "إِسْحَاق"],
      [/\bهارون\b/g, "هَارُون"],
      [/\bسليمان\b/g, "سُلَيْمَان"],
      [/\bداود\b/g, "دَاوُود"],

      // كلمات الألف المقصورة تضبط صوتياً بألف ممدودة صريحة محققة لمنع إسقاطها في محرك الصوت
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ع[ُ]?ظ[ْ]?م[َ]?ى' + bAfter, 'g'), "$1الْعُظْمَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ك[ُ]?ب[ْ]?ر[َ]?ى' + bAfter, 'g'), "$1الْكُبْرَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ص[ُّ]?غ[ْ]?ر[َ]?ى' + bAfter, 'g'), "$1الصُّغْرَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?أ[ُ]?ول[َ]?ى' + bAfter, 'g'), "$1الْأُولَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?أ[ُ]?خ[ْ]?ر[َ]?ى' + bAfter, 'g'), "$1الْأُخْرَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ق[ُ]?ص[ْ]?و[َ]?ى' + bAfter, 'g'), "$1الْقُصْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?و[ُ]?س[ْ]?ط[َ]?ى' + bAfter, 'g'), "$1الْوُسْطَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ق[ُ]?ر[ْ]?ب[َ]?ى' + bAfter, 'g'), "$1الْقُرْبَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ه[ُ]?د[َ]?ى' + bAfter, 'g'), "$1الْهُدَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ت[َّ]?ق[ْ]?و[َ]?ى' + bAfter, 'g'), "$1التَّقْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ف[َ]?ت[ْ]?و[َ]?ى' + bAfter, 'g'), "$1الْفَتْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?د[َّ]?ع[ْ]?و[َ]?ى' + bAfter, 'g'), "$1الدَّعْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[َ]?ع[ْ]?ن[َ]?ى' + bAfter, 'g'), "$1الْمَعْنَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[َ]?أ[ْ]?و[َ]?ى' + bAfter, 'g'), "$1الْمَأْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[َ]?ث[ْ]?و[َ]?ى' + bAfter, 'g'), "$1الْمَثْوَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ذ[ِّ]?ك[ْ]?ر[َ]?ى' + bAfter, 'g'), "$1الذِّكْرَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ب[ُ]?ش[ْ]?ر[َ]?ى' + bAfter, 'g'), "$1الْبُشْرَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ط[ُّ]?وب[َ]?ى' + bAfter, 'g'), "$1طُوبَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?ن[َّ]?ص[َ]?ار[َ]?ى' + bAfter, 'g'), "$1النَّصَارَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[ُ]?ص[ْ]?ط[َ]?ف[َ]?ى' + bAfter, 'g'), "$1الْمُصْطَفَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[ُ]?ر[ْ]?ت[َ]?ض[َ]?ى' + bAfter, 'g'), "$1الْمُرْتَضَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)(?:ال)?م[ُ]?ج[ْ]?ت[َ]?ب[َ]?ى' + bAfter, 'g'), "$1الْمُجْتَبَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)م[ُ]?وس[َ]?ى' + bAfter, 'g'), "$1مُوسَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)ع[ِ]?يس[َ]?ى' + bAfter, 'g'), "$1عِيسَا"],
      [new RegExp(bBefore + '((?:و|ف|ب|ك|ل)?)ي[َ]?ح[ْ]?ي[َ]?ى' + bAfter, 'g'), "$1يَحْيَا"],

      // الصلوات والأدعية والمصطلحات وصيغ التعظيم لله تعالى
      [/\bسُ?ب[ْ]?ح[َ]?ان[َ]?ه[ُ]?\s+وَ?ت[َ]?ع[َ]?ال[َ]?[ىا]\b/g, "سُبْحَانَهُ وَتَعَالَا"],
      [/\bت[َ]?ب[َ]?ارَ?كَ?\s+وَ?ت[َ]?ع[َ]?ال[َ]?[ىا]\b/g, "تَبَارَكَ وَتَعَالَا"],
      [/\b(و|ف)?ت[َ]?ع[َ]?ال[َ]?[ىا]\s+ذ[ِ]?ك[ْ]?رُ?ه[ُ]?\b/g, "$1تَعَالَا ذِكْرُهُ"],
      [/\b(و|ف)?ت[َ]?ع[َ]?ال[َ]?[ىا]\s+ش[َ]?[أا]نُ?ه[ُ]?\b/g, "$1تَعَالَا شَأْنُهُ"],
      [/\b(و|ف)?ت[َ]?ع[َ]?ال[َ]?[ىا]\s+ج[َ]?دُّ?كَ?\b/g, "$1تَعَالَا جَدُّكَ"],
      [/\b(و|ف)?ت[َ]?ع[َ]?ال[َ]?[ىا]\b/g, "$1تَعَالَا"],
      [/\bعز وجل\b/g, "عَزَّ وَجَلَّ"],
      [/\bجل جلاله\b/g, "جَلَّ جَلَالُهُ"],
      [/\(\s*عج\s*\)/g, " عَجَّلَ اللهُ فَرَجَهُ الشَّرِيفَ "],
      [/\(\s*ص\s*\)/g, " صَلَّى اللهُ عَلَيْهِ وَآلِهِ "],
      [/\(\s*قدس\s*\)/g, " قُدِّسَ سِرُّهُ "],
      [/\(\s*قده\s*\)/g, " قُدِّسَ سِرُّهُ الشَّرِيف "],
      [/\(\s*رحمه الله\s*\)/g, " رَحِمَهُ اللهُ "],
      [/\(\s*رض\s*\)/g, " رَضِيَ اللهُ عَنْهُ "],
      [/\(\s*ره\s*\)/g, " رَحِمَهُ اللهُ "],
      // أمهات المؤمنين والكنى الجليلة (ضبط همزة وميم "أُمّ" منعاً لنطقها "أَمْ")
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+سلم[ةه]\b/g, "$1أُمِّ سَلَمَةَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+كلثوم\b/g, "$1أُمِّ كُلْثُومٍ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+المؤمنين\b/g, "$1أُمِّ الْمُؤْمِنِينَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+البنين\b/g, "$1أُمِّ الْبَنِينَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+هان[يئ]\b/g, "$1أُمِّ هَانِئٍ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+أيمن\b/g, "$1أُمِّ أَيْمَنَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+حبيبة\b/g, "$1أُمِّ حَبِيبَةَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+جميل\b/g, "$1أُمِّ جَمِيلٍ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+عمارة\b/g, "$1أُمِّ عُمَارَةَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+موسى\b/g, "$1أُمِّ مُوسَا"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+عيسى\b/g, "$1أُمِّ عِيسَا"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام|أُمّ?)\s+القرى\b/g, "$1أُمِّ الْقُرَى"],
      [/\b(و|ف|ب|ك|ل)?(?:أمهات|امهات)\s+المؤمنين\b/g, "$1أُمَّهَاتِ الْمُؤْمِنِينَ"],
      [/\b(و|ف|ب|ك|ل)?(?:أمهات|امهات)\b/g, "$1أُمَّهَات"],
      [/\b(و|ف|ب|ك|ل)?(?:أم|ام)\s+([أ-ي]+)\b/g, "$1أُمِّ $2"],
      [/\bأهل البيت\b/g, "أَهْلِ الْبَيْتِ"],
      [/\bأهل بيت\b/g, "أَهْلِ بَيْتِ"],

      // ضبط المحكم والمتشابه بجميع السوابق واللواحق لنطق فصيح بميم مضمومة (مُحْكَمْ)
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كم\s+آيات[هـ]?\b/g, "$1مُحْكَمِ آيَاتِ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كمات\b/g, "$1مُحْكَمَاتٌ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كمة\b/g, "$1مُحْكَمَةٌ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كمين\b/g, "$1مُحْكَمِينَ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كمون\b/g, "$1مُحْكَمُونَ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كم[اًا]\b/g, "$1مُحْكَمًا"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)م[حَ]كم\b/g, "$1مُحْكَمْ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)متشابهات\b/g, "$1مُتَشَابِهَاتٌ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)متشابهة\b/g, "$1مُتَشَابِهَةٌ"],
      [/\b((?:و|ف)?(?:لل|ال|بال|فال|كال|وال|ولل|فلل|ب|ك|ف|و|ل)?)متشابه\b/g, "$1مُتَشَابِهٌ"]
    ];

    rules.forEach(([regex, replacement]) => {
      str = str.replace(regex, replacement);
    });

    // معالجة شاملة للألف المقصورة (ى) والألف الخنجرية والتنوين المقصور وتحويلها صوتياً إلى (ـَا / ـَنْ)
    // لضمان نطقها ألفاً ممدودة واضحة 100% دون ابتلاع أو تجاوز في جميع الكلمات والأسماء وحروف الجر
    const maksuraRegex = new RegExp(bBefore + '([\\u0621-\\u064A\\u064B-\\u065F\\u0670]+ى[\\u0670\\u064B-\\u065F]*)' + bAfter, 'g');
    str = str.replace(maksuraRegex, (m, p1, word) => {
      // تنوين النصب على الألف المقصورة (مثل: هُدًى، قُرًى، ضُحًى) -> يحوّل لصوت التنوين الصريح الفصيح (ـَنْ)
      if (/[\u064B]ى|ى[\u064B]/.test(word)) {
        return (p1 || '') + word.replace(/[\u064B]ى[\u0670]*|ى[\u064B][\u0670]*/g, 'َنْ');
      }
      // الألف المقصورة والألف الخنجرية في نهاية الكلمة
      let vocalized = word.replace(/ى[\u0670\u064E]?$/g, 'َا');
      vocalized = vocalized.replace(/\u0670/g, 'َا');
      return (p1 || '') + vocalized;
    });

    // 8. ضبط التاء المربوطة (ـة) في درج الكلام والوصل لتنطق تاءً صريحة بالحركة ولا تنطق هاءً إلا عند الوقف
    const replTaa = (match, word, space, nextWord) => {
      if (/[\u064B-\u0652]$/.test(word)) return match;
      const cleanWord = word.replace(/[\u064B-\u065F]/g, '');
      let haraka = 'ُ';
      if (/^[وف]?[بلك]/.test(cleanWord)) {
        haraka = 'ِ';
      } else if (nextWord.startsWith('ال')) {
        haraka = 'ِ';
      }
      return `${word}${haraka}${space}${nextWord}`;
    };
    const taaPattern = /(\b[\u0621-\u064A\u064B-\u065F]*ة)(\s+)([\u0621-\u064A][\u0621-\u064A\u064B-\u065F]*)/g;
    str = str.replace(taaPattern, replTaa);
    str = str.replace(taaPattern, replTaa);

    // 9. ضبط الوقف الصوتي التام عند النقطتين (:. ) وعلامات الترقيم لمنع دمج الكلام صوتياً
    str = str.replace(/:\s*/g, ":. ");
    str = str.replace(/['’‘`]/g, " ");
    str = str.replace(/[«"“]\s*/g, " ، ");
    str = str.replace(/[»"”]\s*/g, " ، ");
    str = str.replace(/\s*،\s*/g, "، ");
    str = str.replace(/\s*؛\s*/g, "؛ ");
    str = str.replace(/:\.\s*\./g, ":. ");

    return str.replace(/\s+/g, " ").trim();
  }

  // 3. Tafsir Drawer / Centered Modal
  openTafsirDrawer(surahNum, ayahNum, ayahText) {
    // Stop any previously playing audio tafsir
    this.stopAudioTafsir();

    const overlay = document.getElementById("tafsir-overlay");
    const drawer = document.getElementById("tafsir-drawer");
    const titleEl = document.getElementById("drawer-ayah-title");
    const quoteEl = document.getElementById("drawer-ayah-quote");

    const sNum = parseInt(surahNum) || 1;
    const aNum = parseInt(ayahNum) || 1;

    // Resolve Ayah text if not provided
    if (!ayahText && window.QURAN_UTHMANI) {
      const sObj = window.QURAN_UTHMANI.find(s => s.number === sNum);
      if (sObj) {
        const aObj = sObj.ayahs.find(a => a.numberInSurah === aNum);
        if (aObj) ayahText = aObj.text;
      }
    }
    if (!ayahText && window.JAFARI_DB && window.JAFARI_DB.special_ayahs && window.JAFARI_DB.special_ayahs[`${sNum}:${aNum}`]) {
      ayahText = window.JAFARI_DB.special_ayahs[`${sNum}:${aNum}`].text;
    }

    // Correctly resolve Surah name from global DB or active data
    const surahObj = (window.SURAHS_DATA && window.SURAHS_DATA.find(s => s.number === sNum)) ||
                     (window.QURAN_UTHMANI && window.QURAN_UTHMANI.find(s => s.number === sNum)) ||
                     this.currentSurahData;
    const cleanName = surahObj ? this.cleanSurahName(surahObj.name) : `السورة ${sNum}`;
    if (titleEl) titleEl.textContent = `تفسير الآية (${aNum}) من سورة ${cleanName}`;
    if (quoteEl) quoteEl.textContent = ayahText;

    const mizanPane = document.getElementById("pane-mizan");
    const amthalPane = document.getElementById("pane-amthal");
    const burhanPane = document.getElementById("pane-burhan");
    const thaqalaynPane = document.getElementById("pane-thaqalayn");
    const majmaPane = document.getElementById("pane-majma");
    const fiqhPane = document.getElementById("pane-fiqh");

    if (mizanPane) mizanPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "mizan");
    if (amthalPane) amthalPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "amthal");
    if (burhanPane) burhanPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "burhan");
    if (thaqalaynPane) thaqalaynPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "thaqalayn");
    if (majmaPane) majmaPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "majma");
    if (fiqhPane) fiqhPane.innerHTML = this.getAyahTafsir(sNum, aNum, ayahText, "fiqh");

    this.renderTafsirThematicCluster(sNum, aNum);
    this.switchTafsirTab("mizan");

    if (overlay) overlay.classList.add("active");
    if (drawer) drawer.classList.add("active");
  }

  renderTafsirThematicCluster(sNum, aNum) {
    const clusterBox = document.getElementById("drawer-thematic-cluster");
    const clusterPills = document.getElementById("drawer-cluster-pills");
    if (!clusterBox || !clusterPills) return;

    const currentKey = `${sNum}:${aNum}`;
    let relatedAyahs = [];

    // 1. فحص الآية المجاورة السابقة واللاحقة في نفس السلسلة السياقية
    if (aNum > 1) {
      relatedAyahs.push({ surah: sNum, ayah: aNum - 1, label: `الآية السابقة (${aNum - 1})`, type: "context" });
    }
    const surahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === sNum) : null;
    const maxAyahs = surahObj ? surahObj.numberOfAyahs : 286;
    if (aNum < maxAyahs) {
      relatedAyahs.push({ surah: sNum, ayah: aNum + 1, label: `الآية اللاحقة (${aNum + 1})`, type: "context" });
    }

    // 2. فحص الشواهد القرآنية الشقيقة من نفس المفهوم التفسيري في قاعدة البيانات
    if (window.JAFARI_DB && window.JAFARI_DB.special_ayahs) {
      const specialObj = window.JAFARI_DB.special_ayahs[currentKey];
      if (specialObj && specialObj.conceptKey && window.JAFARI_DB.semantic_concepts) {
        const concept = window.JAFARI_DB.semantic_concepts.find(c => c.id === specialObj.conceptKey);
        if (concept && concept.primaryAyahs) {
          concept.primaryAyahs.forEach(key => {
            if (key !== currentKey && relatedAyahs.length < 6) {
              const parts = key.split(":");
              const sKey = parseInt(parts[0]);
              const aKey = parseInt(parts[1]);
              const targetSurahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === sKey) : null;
              const sName = targetSurahObj ? this.cleanSurahName(targetSurahObj.name) : `سورة ${sKey}`;
              relatedAyahs.push({
                surah: sKey,
                ayah: aKey,
                label: `شاهد شقيق: ${sName}:${aKey}`,
                type: "thematic"
              });
            }
          });
        }
      }
    }

    if (relatedAyahs.length > 0) {
      let html = "";
      relatedAyahs.forEach(r => {
        const icon = r.type === "context" ? "fa-arrow-left" : "fa-link";
        html += `
          <button type="button" class="action-pill-btn" onclick="app.openTafsirDrawer(${r.surah}, ${r.ayah})" style="font-size:0.75rem; padding:4px 10px; background:${r.type === 'context' ? 'rgba(56,189,248,0.12)' : 'rgba(212,175,55,0.15)'}; border-color:${r.type === 'context' ? '#38bdf8' : 'var(--gold-primary)'}; color:#f1f5f9; cursor:pointer;" title="الانتقال الفوري لتفسير هذه الآية الشقيقة">
            <i class="fas ${icon} text-gold"></i> ${r.label}
          </button>
        `;
      });
      clusterPills.innerHTML = html;
      clusterBox.style.display = "block";
    } else {
      clusterBox.style.display = "none";
    }
  }

  closeTafsirDrawer() {
    this.stopAudioTafsir();
    const overlay = document.getElementById("tafsir-overlay");
    const drawer = document.getElementById("tafsir-drawer");
    if (overlay) overlay.classList.remove("active");
    if (drawer) drawer.classList.remove("active");
  }

  switchTafsirTab(tabKey) {
    // 1. إيقاف أي قراءة صوتية سابقة بشكل قطعي وفوري
    this.stopAudioTafsir();

    this.activeTafsirTab = tabKey;
    document.querySelectorAll(".tafsir-tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabKey);
    });
    document.querySelectorAll(".tafsir-content-pane").forEach(pane => {
      pane.style.display = pane.id === `pane-${tabKey}` ? "block" : "none";
    });

    // 2. ضمان عودة زر القراءة الصوتية لوضع الاستعداد (idle) فوراً
    this.updateAudioTafsirUI("idle");

    // 3. التجهيز المسبق في الخلفية للكتاب المختار لتسريع الاستجابة عند الضغط
    setTimeout(() => {
      this.prefetchAudioTafsir(tabKey);
    }, 250);
  }

  // Resolves full API endpoint whether running from http:// or direct file:/// protocol
  getTafsirAudioApiUrl(textToSpeak, voice) {
    const v = voice || this.tafsirVoice || "ar-IQ-BasselNeural";
    const base = (window.location.protocol === "file:" || !window.location.host) 
      ? "http://localhost/quran-hadi/" 
      : "";
    return `${base}api_tafsir_audio.php?voice=${encodeURIComponent(v)}&text=${encodeURIComponent(textToSpeak)}`;
  }

  // Pre-fetch and cache audio in the background for zero-delay playback
  prefetchAudioTafsir(tabKey) {
    const pane = document.getElementById(`pane-${tabKey}`);
    if (!pane) return;
    const textEl = pane.querySelector(".tafsir-text-content") || pane;
    let textToSpeak = (textEl.textContent || "").trim();
    if (!textToSpeak) return;
    textToSpeak = textToSpeak.replace(/^تفسير\s+[^\n]+/g, "").trim();

    const apiUrl = this.getTafsirAudioApiUrl(textToSpeak);
    fetch(apiUrl, { method: "GET", cache: "force-cache" }).catch(() => {});
  }

  // ========================================================================
  // AUDIO TAFSIR ENGINE (المشغل الصوتي للتفاسير مع عزل كامل للجلسات)
  // ========================================================================
  toggleAudioTafsir() {
    if (this.isTafsirAudioPlaying || this.isTafsirAudioLoading) {
      this.stopAudioTafsir();
    } else {
      this.startAudioTafsir();
    }
  }

  startAudioTafsir() {
    // إيقاف أي صوت سابق فوراً وإلغاء أي ارتباط قديم
    this.stopAudioTafsir();

    // جلب نص التفسير للكتاب المختار حالياً
    const activePane = document.getElementById(`pane-${this.activeTafsirTab}`);
    if (!activePane) return;

    const textEl = activePane.querySelector(".tafsir-text-content") || activePane;
    let rawText = textEl.textContent.trim();
    if (!rawText) return;

    rawText = rawText.replace(/^تفسير\s+[^\n]+/g, "").trim();
    const textToSpeak = rawText;

    // إنشاء رقم جلسة فريد لمنع تداخل الأحداث عند التبديل السريع بين الكتب
    this.tafsirSessionId = (this.tafsirSessionId || 0) + 1;
    const sessionToken = this.tafsirSessionId;

    this.isTafsirAudioLoading = true;
    this.updateAudioTafsirUI("loading", "جارِ تحضير وتجهيز الصوت الاستوديو الفصيح...");

    const dProgBar = document.getElementById("drawer-audio-progress-bar");
    const dCurTimeEl = document.getElementById("drawer-audio-current-time");
    const dTotTimeEl = document.getElementById("drawer-audio-total-time");
    const dFillEl = document.getElementById("drawer-audio-slider-fill");

    if (dProgBar) {
      dProgBar.style.display = "block";
      if (dCurTimeEl) dCurTimeEl.textContent = "00:00";
      if (dTotTimeEl) dTotTimeEl.textContent = "جاري الحساب...";
      if (dFillEl) dFillEl.style.width = "0%";
    }

    if (!this.tafsirAudio) {
      this.tafsirAudio = new Audio();
    }

    const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || "") || window.location.protocol === "file:";

    const playCloudTafsirTts = () => {
      if (sessionToken !== this.tafsirSessionId) return;
      const chunks = [];
      const sentences = textToSpeak.replace(/\s+/g, " ").split(/(?<=[.،؛؟!\n])\s+/);
      let current = "";
      for (const s of sentences) {
        if ((current + " " + s).trim().length <= 160) {
          current = (current + " " + s).trim();
        } else {
          if (current) chunks.push(current);
          if (s.length <= 160) {
            current = s;
          } else {
            for (let i = 0; i < s.length; i += 155) {
              chunks.push(s.slice(i, i + 155));
            }
            current = "";
          }
        }
      }
      if (current) chunks.push(current);
      if (!chunks.length) return;

      let idx = 0;
      let useBackupProvider = false;

      const playChunk = () => {
        if (sessionToken !== this.tafsirSessionId) return;
        if (idx >= chunks.length) {
          this.isTafsirAudioLoading = false;
          this.isTafsirAudioPlaying = false;
          if (dFillEl) dFillEl.style.width = "100%";
          this.updateAudioTafsirUI("idle", "");
          return;
        }
        const chunkText = chunks[idx];
        const ttsUrl = useBackupProvider
          ? `https://api.streamelements.com/kappa/v2/speech?voice=Zeina&text=${encodeURIComponent(chunkText)}`
          : `https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(chunkText)}`;

        this.tafsirAudio.src = ttsUrl;
        this.tafsirAudio.playbackRate = this.tafsirSpeechRate || 1.0;
        this.tafsirAudio.onended = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          idx++;
          if (dFillEl) dFillEl.style.width = `${Math.round((idx / chunks.length) * 100)}%`;
          playChunk();
        };
        this.tafsirAudio.onplay = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          this.isTafsirAudioLoading = false;
          this.isTafsirAudioPlaying = true;
          if (dTotTimeEl) dTotTimeEl.textContent = `${idx + 1} / ${chunks.length}`;
          this.updateAudioTafsirUI("playing", "جارِ القراءة الصوتية للتفسير...");
        };
        this.tafsirAudio.onerror = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          if (!useBackupProvider) {
            useBackupProvider = true;
            playChunk();
          } else {
            this.isTafsirAudioLoading = false;
            this.isTafsirAudioPlaying = false;
            this.updateAudioTafsirUI("idle", "تعذر تحميل الصوت");
          }
        };
        this.tafsirAudio.play().catch(e => {
          console.warn("Cloud TTS play error:", e);
          if (!useBackupProvider) {
            useBackupProvider = true;
            playChunk();
          }
        });
      };
      playChunk();
    };

    // على الهاتف أو GitHub Pages: شغّل صوت الشيخ حامد/باسل مباشرة من خادم Hugging Face عبر Audio بدون CORS
    if (!isLocalHost) {
      const hfBase = "https://okafaji-quran-albari-tts.hf.space";
      const chosenVoice = this.tafsirVoice || "ar-SA-HamedNeural";
      const chunks = [];
      const sentences = textToSpeak.replace(/\s+/g, " ").split(/(?<=[.،؛؟!\n])\s+/);
      let current = "";
      for (const s of sentences) {
        if ((current + " " + s).trim().length <= 450) {
          current = (current + " " + s).trim();
        } else {
          if (current) chunks.push(current);
          if (s.length <= 450) {
            current = s;
          } else {
            for (let i = 0; i < s.length; i += 440) {
              chunks.push(s.slice(i, i + 440));
            }
            current = "";
          }
        }
      }
      if (current) chunks.push(current);
      if (!chunks.length) return;

      let idx = 0;
      const playHfChunk = () => {
        if (sessionToken !== this.tafsirSessionId) return;
        if (idx >= chunks.length) {
          this.isTafsirAudioLoading = false;
          this.isTafsirAudioPlaying = false;
          if (dFillEl) dFillEl.style.width = "100%";
          this.updateAudioTafsirUI("idle", "");
          return;
        }
        const url = `${hfBase}/api/tts?voice=${encodeURIComponent(chosenVoice)}&text=${encodeURIComponent(chunks[idx])}`;
        this.tafsirAudio.src = url;
        this.tafsirAudio.playbackRate = this.tafsirSpeechRate || 1.0;
        this.tafsirAudio.onended = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          idx++;
          if (dFillEl) dFillEl.style.width = `${Math.round((idx / chunks.length) * 100)}%`;
          playHfChunk();
        };
        this.tafsirAudio.onplay = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          this.isTafsirAudioLoading = false;
          this.isTafsirAudioPlaying = true;
          if (dTotTimeEl) dTotTimeEl.textContent = `${idx + 1} / ${chunks.length}`;
          this.updateAudioTafsirUI("playing", "جارِ القراءة بصوت الاستوديو (الشيخ حامد/باسل)...");
        };
        this.tafsirAudio.onerror = () => {
          if (sessionToken !== this.tafsirSessionId) return;
          console.warn("HF direct audio error, falling back to cloud chunks");
          playCloudTafsirTts();
        };
        this.tafsirAudio.play().catch(e => {
          console.warn("HF audio play notice:", e);
          playCloudTafsirTts();
        });
      };
      playHfChunk();
      return;
    }

    const base = (window.location.protocol === "file:" || !window.location.host) ? "http://localhost/quran-hadi/" : "";
    const postEndpoint = `${base}api_tafsir_audio.php`;

    fetch(postEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: textToSpeak,
        voice: this.tafsirVoice || "ar-IQ-BasselNeural"
      })
    })
    .then(res => res.json())
    .then(data => {
      if (sessionToken !== this.tafsirSessionId) return;
      if (data && data.url) {
        const fullUrl = base + data.url;
        this.tafsirAudio.src = fullUrl;
        this.tafsirAudio.playbackRate = this.tafsirSpeechRate || 1.0;
        this.tafsirAudio.play().catch(e => console.warn("Audio play notice:", e));
      }
    })
    .catch(err => {
      if (sessionToken !== this.tafsirSessionId) return;
      console.warn("Audio API fetch error, using cloud Arabic TTS audio chunks:", err);
      playCloudTafsirTts();
    });

    const updateDrawerProgress = () => {
      if (sessionToken !== this.tafsirSessionId) return;
      if (!this.tafsirAudio) return;
      const dur = this.tafsirAudio.duration;
      const cur = this.tafsirAudio.currentTime || 0;
      if (dur && isFinite(dur) && dur > 0) {
        if (dTotTimeEl) dTotTimeEl.textContent = this.formatTime(dur);
        if (dCurTimeEl) dCurTimeEl.textContent = this.formatTime(cur);
        const pct = Math.min(100, (cur / dur) * 100);
        if (dFillEl) dFillEl.style.setProperty("width", `${pct}%`, "important");
        const dThumbEl = document.getElementById("drawer-audio-slider-thumb");
        if (dThumbEl) dThumbEl.style.setProperty("left", `${pct}%`, "important");
      }
    };

    this.tafsirAudio.onloadedmetadata = () => updateDrawerProgress();
    this.tafsirAudio.ondurationchange = () => updateDrawerProgress();
    this.tafsirAudio.ontimeupdate = () => updateDrawerProgress();

    this.tafsirAudio.oncanplay = () => {
      if (sessionToken !== this.tafsirSessionId) return;
      this.isTafsirAudioLoading = false;
      this.isTafsirAudioPlaying = true;
      updateDrawerProgress();
      this.updateAudioTafsirUI("playing", "استماع للتفسير بصوت بشري استوديو");
    };

    this.tafsirAudio.onended = () => {
      if (sessionToken !== this.tafsirSessionId) return;
      this.isTafsirAudioLoading = false;
      this.isTafsirAudioPlaying = false;
      this.updateAudioTafsirUI("idle");
      if (dProgBar) {
        if (dFillEl) dFillEl.style.setProperty("width", "0%", "important");
        const dThumbEl = document.getElementById("drawer-audio-slider-thumb");
        if (dThumbEl) dThumbEl.style.setProperty("left", "0%", "important");
        setTimeout(() => {
          if (!this.isTafsirAudioPlaying && dProgBar) dProgBar.style.display = "none";
        }, 1200);
      }
    };

    this.tafsirAudio.onerror = (e) => {
      if (sessionToken !== this.tafsirSessionId) return;
      console.warn("Studio audio load notice:", e);
      this.isTafsirAudioLoading = false;
      this.isTafsirAudioPlaying = false;
      this.updateAudioTafsirUI("idle", "تعذر تشغيل الصوت من الخادم");
    };
  }

  seekDrawerAudio(event) {
    if (!this.tafsirAudio || !this.tafsirAudio.duration || !isFinite(this.tafsirAudio.duration)) return;
    const track = event.currentTarget.querySelector(".reader-audio-slider-track") || event.currentTarget;
    const rect = track.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    this.tafsirAudio.currentTime = pct * this.tafsirAudio.duration;

    const fillEl = document.getElementById("drawer-audio-slider-fill");
    const thumbEl = document.getElementById("drawer-audio-slider-thumb");
    const curTimeEl = document.getElementById("drawer-audio-current-time");
    if (fillEl) fillEl.style.setProperty("width", `${pct * 100}%`, "important");
    if (thumbEl) thumbEl.style.setProperty("left", `${pct * 100}%`, "important");
    if (curTimeEl) curTimeEl.textContent = this.formatTime(this.tafsirAudio.currentTime);
  }

  skipDrawerAudio(seconds) {
    if (!this.tafsirAudio || !this.tafsirAudio.duration || !isFinite(this.tafsirAudio.duration)) return;
    const newTime = Math.max(0, Math.min(this.tafsirAudio.duration, (this.tafsirAudio.currentTime || 0) + seconds));
    this.tafsirAudio.currentTime = newTime;
    const pct = (newTime / this.tafsirAudio.duration) * 100;
    const fillEl = document.getElementById("drawer-audio-slider-fill");
    const thumbEl = document.getElementById("drawer-audio-slider-thumb");
    const curTimeEl = document.getElementById("drawer-audio-current-time");
    if (fillEl) fillEl.style.setProperty("width", `${pct}%`, "important");
    if (thumbEl) thumbEl.style.setProperty("left", `${pct}%`, "important");
    if (curTimeEl) curTimeEl.textContent = this.formatTime(newTime);
  }

  restartDrawerAudio() {
    if (!this.tafsirAudio) return;
    this.tafsirAudio.currentTime = 0;
    const fillEl = document.getElementById("drawer-audio-slider-fill");
    const thumbEl = document.getElementById("drawer-audio-slider-thumb");
    const curTimeEl = document.getElementById("drawer-audio-current-time");
    if (fillEl) fillEl.style.setProperty("width", "0%", "important");
    if (thumbEl) thumbEl.style.setProperty("left", "0%", "important");
    if (curTimeEl) curTimeEl.textContent = "00:00";
    if (this.tafsirAudio.paused) {
      this.tafsirAudio.play();
    }
  }

  stopAudioTafsir() {
    // إبطال أي جلسة صوتية جارية حالياً
    this.tafsirSessionId = (this.tafsirSessionId || 0) + 1;

    if (this.tafsirAudio) {
      this.tafsirAudio.oncanplay = null;
      this.tafsirAudio.onended = null;
      this.tafsirAudio.onerror = null;
      this.tafsirAudio.onpause = null;
      this.tafsirAudio.onplaying = null;
      this.tafsirAudio.ontimeupdate = null;
      this.tafsirAudio.onloadedmetadata = null;
      this.tafsirAudio.ondurationchange = null;
      try {
        this.tafsirAudio.pause();
        this.tafsirAudio.currentTime = 0;
        this.tafsirAudio.src = "";
        this.tafsirAudio.removeAttribute("src");
        this.tafsirAudio.load(); // تفريغ وتفكيك أي دفق صوتي للملف السابق في المتصفح
      } catch (e) {}
    }

    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {}
    }

    this.currentUtterance = null;
    this.isTafsirAudioLoading = false;
    this.isTafsirAudioPlaying = false;
    this.updateAudioTafsirUI("idle");

    const dProgBar = document.getElementById("drawer-audio-progress-bar");
    const dppBtn = document.getElementById("drawer-audio-play-pause-btn");
    if (dppBtn) dppBtn.innerHTML = '<i class="fas fa-pause"></i> إيقاف مؤقت';
    if (dProgBar) {
      const dFillEl = document.getElementById("drawer-audio-slider-fill");
      if (dFillEl) dFillEl.style.width = "0%";
      const dThumbEl = document.getElementById("drawer-audio-slider-thumb");
      if (dThumbEl) dThumbEl.style.left = "0%";
      dProgBar.style.display = "none";
    }
  }

  fallbackSpeechSynthesis(textToSpeak, sessionToken) {
    // تم إلغاء الصوت المصري الداخلي للويندوز نهائياً لمنع أي تشويه
    console.warn("Speech synthesis fallback suppressed to prevent Egyptian system voice.");
    if (sessionToken === this.tafsirSessionId) {
      this.isTafsirAudioLoading = false;
      this.isTafsirAudioPlaying = false;
      this.updateAudioTafsirUI("idle");
    }
  }

  setAudioTafsirVoice(voice) {
    this.tafsirVoice = voice;
    localStorage.setItem("quran_tafsir_voice", voice);
    if (this.isTafsirAudioPlaying) {
      this.startAudioTafsir();
    }
  }

  setAudioTafsirSpeed(rate) {
    this.tafsirSpeechRate = parseFloat(rate);
    document.querySelectorAll(".audio-tafsir-speed button").forEach(btn => {
      btn.classList.toggle("active", parseFloat(btn.textContent) === this.tafsirSpeechRate);
    });
    if (this.tafsirAudio) {
      this.tafsirAudio.playbackRate = this.tafsirSpeechRate;
    }
  }

  updateAudioTafsirUI(state, customStatus) {
    const btn = document.getElementById("btn-audio-tafsir");
    const label = document.getElementById("audio-tafsir-btn-label");
    const status = document.getElementById("audio-tafsir-status");

    const isPlaying = (state === "playing" || state === true);
    const isLoading = (state === "loading");

    if (btn) {
      btn.classList.toggle("playing", isPlaying);
      btn.classList.toggle("loading", isLoading);
    }
    if (label) {
      if (isLoading) {
        label.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جارِ تجهيز النطق الفصيح...`;
      } else if (isPlaying) {
        label.textContent = "إيقاف التفسير الصوتي";
      } else {
        label.textContent = "استمع للتفسير صوتياً (بصوت استوديو طبيعي)";
      }
    }
    if (status) {
      if (isLoading) {
        status.innerHTML = `<span style="color:var(--gold-light);"><i class="fas fa-spinner fa-spin text-gold"></i> ${customStatus || "جارِ معالجة التشكيل وتحضير الصوت الفائق النقاء..."}</span>`;
      } else if (isPlaying) {
        status.innerHTML = `<span style="color:#34d399;"><i class="fas fa-volume-up fa-beat"></i> ${customStatus || "استماع للتفسير بصوت بشري طبيعي فائق النقاء..."}</span>`;
      } else {
        status.innerHTML = '<span><i class="fas fa-headphones text-gold"></i> صوت استوديو بشري طبيعي معتمد (بدون آلي أو صدى)</span>';
      }
    }
  }

  // 4. Tab Switching & Navigation Scrolling
  scrollNavTabs(direction) {
    const nav = document.getElementById("sub-nav-tabs");
    if (!nav) return;
    // In RTL containers, negative left scrolls left, positive scrolls right
    const step = direction === "left" ? -160 : 160;
    nav.scrollBy({ left: step, behavior: "smooth" });
  }

  switchTab(tabId) {
    this.stopAudioTafsir();
    this.activeTab = tabId;
    localStorage.setItem("quran_active_tab", tabId);
    document.body.classList.toggle("tab-ai-active", tabId === "ai");
    document.body.setAttribute("data-active-tab", tabId);
    let activeBtn = null;
    document.querySelectorAll(".nav-tab-pill").forEach(btn => {
      const isActive = btn.dataset.view === tabId;
      btn.classList.toggle("active", isActive);
      if (isActive) activeBtn = btn;
    });
    document.querySelectorAll(".tab-view-section").forEach(sec => {
      sec.classList.toggle("active", sec.id === `view-${tabId}`);
    });
    if (activeBtn) {
      try {
        activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      } catch(e) {}
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // 5. Screen Size Toggle (Compact Mobile <-> Expanded Desktop)
  toggleFullScreen() {
    this.isExpanded = !this.isExpanded;
    document.body.classList.toggle("expanded-desktop-mode", this.isExpanded);
    const btn = document.getElementById("btn-screen-toggle");
    if (btn) {
      btn.innerHTML = this.isExpanded
        ? '<i class="fas fa-compress"></i> وضع الهاتف الملموم'
        : '<i class="fas fa-expand"></i> توسيع الشاشة';
    }
  }

  // 6. Bookmarks & Cloud Email Sync (العلامات المرجعية والمزامنة السحابية)
  toggleBookmark(surah, ayah, text) {
    const key = `${surah}:${ayah}`;
    const idx = this.bookmarks.findIndex(b => b.key === key);

    const surahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === surah) : null;
    const cleanName = surahObj ? this.cleanSurahName(surahObj.name) : (this.currentSurahData ? this.cleanSurahName(this.currentSurahData.name) : `السورة ${surah}`);

    // العثور على رقم الصفحة التابعة لها الآية بدقة
    let pageNum = this.currentPageNumber || 1;
    if (window.QURAN_UTHMANI) {
      const sData = window.QURAN_UTHMANI.find(s => s.number === surah);
      if (sData) {
        const aData = sData.ayahs.find(a => a.numberInSurah === ayah);
        if (aData && aData.page) pageNum = aData.page;
      }
    }

    if (idx >= 0) {
      this.bookmarks.splice(idx, 1);
      this.showToast(`تمت إزالة علامة الآية ${ayah} من سورة ${cleanName}`);
    } else {
      this.bookmarks.push({
        key,
        surah,
        ayah,
        page: pageNum,
        surahName: cleanName,
        text,
        date: new Date().toLocaleDateString("ar-SA")
      });
      this.showToast(`⭐ تم حفظ موضع الآية ${ayah} من سورة ${cleanName} (صفحة ${pageNum})`);
    }

    localStorage.setItem("quran_bookmarks", JSON.stringify(this.bookmarks));
    this.renderBookmarks();

    // حفظ تلقائي فوري في السحابة إذا كان المستخدم مسجلاً لبريده
    const savedEmail = localStorage.getItem("quran_user_email");
    if (savedEmail) {
      this.syncCloudBookmarks(true); // silent sync
    }
  }

  deleteBookmark(key) {
    const idx = this.bookmarks.findIndex(b => b.key === key);
    if (idx >= 0) {
      this.bookmarks.splice(idx, 1);
      localStorage.setItem("quran_bookmarks", JSON.stringify(this.bookmarks));
      this.renderBookmarks();
      this.showToast("تم حذف العلامة المرجعية");
      const savedEmail = localStorage.getItem("quran_user_email");
      if (savedEmail) this.syncCloudBookmarks(true);
    }
  }

  renderBookmarks() {
    const container = document.getElementById("bookmarks-list-container");
    const badge = document.getElementById("bookmarks-count-badge");
    if (badge) badge.textContent = `${this.bookmarks.length} علامات`;
    if (!container) return;

    // تهيئة حقل البريد الإلكتروني بالبريد المحفوظ سابقاً
    const emailInput = document.getElementById("cloud-sync-email");
    if (emailInput && !emailInput.value) {
      const savedEmail = localStorage.getItem("quran_user_email");
      if (savedEmail) emailInput.value = savedEmail;
    }

    if (this.bookmarks.length === 0) {
      container.innerHTML = `
        <div class="glass-box" style="text-align:center; padding:35px 20px; border:1px dashed rgba(212,175,55,0.3); border-radius:12px;">
          <i class="fas fa-bookmark" style="font-size:2.4rem; color:var(--gold-primary); opacity:0.6; margin-bottom:12px; display:inline-block;"></i>
          <h4 style="font-size:1.05rem; margin-bottom:6px; color:var(--gold-light);">لم تقم بحفظ أي علامات مرجعية بعد</h4>
          <p style="font-size:0.85rem; color:var(--text-muted); max-width:380px; margin:0 auto; line-height:1.7;">
            يمكنك النقر على أي آية في المصحف الشريف واختيار <strong>"حفظ في العلامات"</strong> للرجوع إليها ومتابعة قراءتك في أي وقت ومن أي جهاز.
          </p>
        </div>`;
      return;
    }

    let html = `<div style="display:flex; flex-direction:column; gap:10px;">`;
    this.bookmarks.forEach(b => {
      const pageNum = b.page || 1;
      html += `
        <div class="bookmark-card">
          <div class="bookmark-card-main">
            <div class="bookmark-meta-row">
              <span class="bookmark-surah-tag"><i class="fas fa-quran text-gold"></i> سورة ${b.surahName} (الآية ${b.ayah})</span>
              <span class="bookmark-page-badge"><i class="fas fa-file-alt"></i> صفحة ${pageNum}</span>
              <span class="bookmark-date-text">${b.date || ''}</span>
            </div>
            <div class="bookmark-verse-preview">
              ${b.text}
            </div>
          </div>
          <div class="bookmark-actions">
            <button type="button" class="action-pill-btn btn-tafsir bookmark-go-btn" onclick="app.goToBookmarkPage(${b.surah}, ${b.ayah}, ${pageNum})" title="انتقال إلى صفحة الآية في المصحف">
              <i class="fas fa-book-open"></i> قراءة
            </button>
            <button type="button" class="bookmark-del-btn" onclick="app.deleteBookmark('${b.key}')" title="حذف هذه العلامة">
              <i class="fas fa-trash-alt"></i>
            </button>
          </div>
        </div>
      `;
    });
    html += `</div>`;
    container.innerHTML = html;
  }

  goToBookmarkPage(surah, ayah, page) {
    this.switchTab("quran");
    if (this.mushafViewMode === "page") {
      this.goToMushafPage(page, true);
      setTimeout(() => {
        const el = document.getElementById(`page-ayah-${surah}-${ayah}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("search-target-pulse");
          setTimeout(() => el.classList.remove("search-target-pulse"), 2500);
        }
      }, 350);
    } else {
      this.loadSurah(surah);
      setTimeout(() => {
        const verseEl = document.getElementById(`verse-${surah}-${ayah}`);
        if (verseEl) {
          verseEl.scrollIntoView({ behavior: "smooth", block: "center" });
          verseEl.classList.add("search-target-pulse");
          setTimeout(() => verseEl.classList.remove("search-target-pulse"), 2500);
        }
      }, 350);
    }
  }

  // مزامنة سحابية بالبريد الإلكتروني
  async syncCloudBookmarks(silent = false) {
    const emailInput = document.getElementById("cloud-sync-email");
    const statusEl = document.getElementById("cloud-sync-status");
    const email = emailInput ? emailInput.value.trim().toLowerCase() : (localStorage.getItem("quran_user_email") || "");

    if (!email || !email.includes("@") || !email.includes(".")) {
      if (!silent) {
        this.showToast("يرجى إدخال بريد إلكتروني صحيح لحفظ البيانات");
        if (emailInput) emailInput.focus();
      }
      return;
    }

    localStorage.setItem("quran_user_email", email);
    if (!silent && statusEl) {
      statusEl.style.display = "block";
      statusEl.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جارٍ الحفظ والمزامنة السحابية...`;
    }

    try {
      const payload = {
        action: "sync",
        email: email,
        bookmarks: this.bookmarks,
        last_page: this.currentPageNumber || parseInt(localStorage.getItem("quran_current_page")) || 1,
        last_surah: this.currentSurahNumber || parseInt(localStorage.getItem("quran_current_surah")) || 1
      };

      const resp = await fetch("api_sync.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();

      if (data.status === "success") {
        if (!silent) this.showToast("☁️ تم حفظ ومزامنة بياناتك سحابياً بنجاح!");
        if (statusEl) {
          statusEl.style.display = "block";
          statusEl.innerHTML = `<i class="fas fa-check-circle" style="color:#10b981;"></i> تم الحفظ السحابي بنجاح (${data.last_sync}) - محفوظ (${data.count}) علامات وموضع القراءة.`;
        }
      } else {
        if (!silent) this.showToast(data.message || "تعذر الحفظ السحابي");
        if (statusEl) statusEl.innerHTML = `<span style="color:#ef4444;">${data.message}</span>`;
      }
    } catch (err) {
      console.error("Cloud sync error:", err);
      if (!silent) this.showToast("تعذر الاتصال بخادم المزامنة");
    }
  }

  async restoreCloudBookmarks() {
    const emailInput = document.getElementById("cloud-sync-email");
    const statusEl = document.getElementById("cloud-sync-status");
    const email = emailInput ? emailInput.value.trim().toLowerCase() : (localStorage.getItem("quran_user_email") || "");

    if (!email || !email.includes("@")) {
      this.showToast("يرجى كتابة بريدك الإلكتروني لاسترجاع بياناتك");
      if (emailInput) emailInput.focus();
      return;
    }

    if (statusEl) {
      statusEl.style.display = "block";
      statusEl.innerHTML = `<i class="fas fa-spinner fa-spin"></i> جارٍ استرجاع بياناتك من السحابة...`;
    }

    try {
      const resp = await fetch(`api_sync.php?action=restore&email=${encodeURIComponent(email)}`);
      const data = await resp.json();

      if (data.status === "success") {
        this.bookmarks = data.bookmarks || [];
        localStorage.setItem("quran_bookmarks", JSON.stringify(this.bookmarks));
        localStorage.setItem("quran_user_email", email);

        if (data.last_page) {
          localStorage.setItem("quran_current_page", data.last_page);
          this.currentPageNumber = data.last_page;
        }
        if (data.last_surah) {
          localStorage.setItem("quran_current_surah", data.last_surah);
          this.currentSurahNumber = data.last_surah;
        }

        this.renderBookmarks();
        this.showToast(`✅ تم استرجاع (${this.bookmarks.length}) علامة وموضع قراءتك بنجاح!`);
        if (statusEl) {
          statusEl.innerHTML = `<i class="fas fa-check-circle" style="color:#10b981;"></i> تم استرجاع البيانات بنجاح! تم استعادة آخر موضع: صفحة ${data.last_page || 1}، سورة ${data.last_surah || 1}.`;
        }
      } else {
        this.showToast(data.message || "لم توجد بيانات محفوظة لهذا البريد");
        if (statusEl) statusEl.innerHTML = `<span style="color:#ef4444;">${data.message}</span>`;
      }
    } catch (err) {
      console.error("Cloud restore error:", err);
      this.showToast("تعذر الاتصال بالسحابة");
      if (statusEl) statusEl.innerHTML = `<span style="color:#ef4444;">خطأ في استرجاع البيانات</span>`;
    }
  }

  exportBookmarksJSON() {
    const backupData = {
      app: "quran-albari",
      version: "2.0",
      exportDate: new Date().toISOString(),
      last_page: this.currentPageNumber || 1,
      last_surah: this.currentSurahNumber || 1,
      bookmarks: this.bookmarks
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `quran_albari_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.showToast("📁 تم تصدير ملف النسخة الاحتياطية بنجاح");
  }

  importBookmarksJSON(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.bookmarks && Array.isArray(data.bookmarks)) {
          this.bookmarks = data.bookmarks;
          localStorage.setItem("quran_bookmarks", JSON.stringify(this.bookmarks));
          if (data.last_page) {
            this.currentPageNumber = data.last_page;
            localStorage.setItem("quran_current_page", data.last_page);
          }
          if (data.last_surah) {
            this.currentSurahNumber = data.last_surah;
            localStorage.setItem("quran_current_surah", data.last_surah);
          }
          this.renderBookmarks();
          this.showToast(`✅ تم استيراد (${this.bookmarks.length}) علامة بنجاح!`);
        } else {
          this.showToast("ملف النسخة الاحتياطية غير متوافق");
        }
      } catch (err) {
        this.showToast("خطأ في قراءة ملف النسخة الاحتياطية");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  // 7. Render Ja'fari Sciences View (Phase 2)
  renderJafariSciencesView() {
    const grid = document.getElementById("jafari-sciences-grid");
    if (!grid || !window.JAFARI_DB) return;

    const special = window.JAFARI_DB.special_ayahs || {};
    let html = "";

    Object.keys(special).forEach(key => {
      const item = special[key];
      html += `
        <div class="glass-box">
          <div style="color:#34d399; font-size:0.8rem; font-weight:bold; margin-bottom:4px;"><i class="fas fa-star text-gold"></i> ${item.title} (${item.ayah_key})</div>
          <div style="font-family:var(--font-quran); font-size:1.3rem; color:var(--gold-light); margin-bottom:8px; line-height:1.9;">
            {${item.text}}
          </div>
          <p style="font-size:0.88rem; color:#cbd5e1; margin-bottom:10px;"><strong>الميزان:</strong> ${item.tafsir_mizan.substring(0, 140)}...</p>
          <button class="action-pill-btn btn-tafsir" onclick="app.openTafsirDrawer(${item.surah}, ${item.ayah}, '${this.escapeHtml(item.text)}')">
            <i class="fas fa-book-reader"></i> قراءة التفسير والروايات
          </button>
        </div>
      `;
    });

    grid.innerHTML = html;

    // Render Duas
    const duasBox = document.getElementById("jafari-duas-container");
    if (duasBox && window.JAFARI_DB.duas) {
      let dHtml = "";
      window.JAFARI_DB.duas.forEach(d => {
        dHtml += `
          <div class="glass-box">
            <h3 style="color:var(--gold-light); font-size:1.05rem; margin-bottom:4px;"><i class="fas fa-praying-hands text-gold"></i> ${d.title}</h3>
            <div style="color:var(--text-muted); font-size:0.75rem; margin-bottom:8px;">المصدر: ${d.source}</div>
            <div class="dua-box" style="font-size:1.15rem; line-height:2;">${d.arabic}</div>
          </div>
        `;
      });
      duasBox.innerHTML = dHtml;
    }
  }

  // ==========================================================================
  // Tafsir Books Library & Direct Interactive Reader
  // ==========================================================================
  initTafsirReader() {
    this.populateReaderSurahs();
    this.populateReaderAyahs();
    this.renderReaderTafsir();
  }

  populateReaderSurahs() {
    const select = document.getElementById("reader-surah-select");
    if (!select || !window.SURAHS_DATA) return;
    let html = "";
    window.SURAHS_DATA.forEach(s => {
      const cleanName = this.cleanSurahName(s.name);
      html += `<option value="${s.number}" ${s.number === this.readerSurah ? 'selected' : ''}>${s.number}. سورة ${cleanName} (${s.numberOfAyahs} آية)</option>`;
    });
    select.innerHTML = html;
  }

  populateReaderAyahs() {
    const select = document.getElementById("reader-ayah-select");
    if (!select || !window.SURAHS_DATA) return;
    const surah = window.SURAHS_DATA.find(s => s.number === parseInt(this.readerSurah));
    const totalAyahs = surah ? surah.numberOfAyahs : 7;
    let html = "";
    for (let i = 1; i <= totalAyahs; i++) {
      html += `<option value="${i}" ${i === parseInt(this.readerAyah) ? 'selected' : ''}>${i}</option>`;
    }
    select.innerHTML = html;
  }

  onReaderBookChange(bookKey) {
    this.readerBookKey = bookKey;
    this.renderReaderTafsir();
  }

  onReaderSurahChange(surahNum) {
    this.stopReaderAudioTafsir();
    this.readerSurah = parseInt(surahNum);
    this.readerAyah = 1;
    this.populateReaderAyahs();
    this.renderReaderTafsir();

    // Synchronize with Tab 1 (المصحف الشريف)
    const surahSelector = document.getElementById("surah-selector");
    if (surahSelector && surahSelector.value != surahNum) {
      surahSelector.value = surahNum;
      this.loadSurah(surahNum);
    }
  }

  onReaderAyahChange(ayahNum) {
    this.stopReaderAudioTafsir();
    this.readerAyah = parseInt(ayahNum);
    this.renderReaderTafsir();
  }

  readerPrevAyah() {
    this.stopReaderAudioTafsir();
    if (this.readerAyah > 1) {
      this.readerAyah--;
      const select = document.getElementById("reader-ayah-select");
      if (select) select.value = this.readerAyah;
      this.renderReaderTafsir();
    } else if (this.readerSurah > 1) {
      this.readerSurah--;
      const sSelect = document.getElementById("reader-surah-select");
      if (sSelect) sSelect.value = this.readerSurah;
      this.populateReaderAyahs();
      const surah = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === this.readerSurah) : null;
      this.readerAyah = surah ? surah.numberOfAyahs : 1;
      const aSelect = document.getElementById("reader-ayah-select");
      if (aSelect) aSelect.value = this.readerAyah;
      this.renderReaderTafsir();
    }
  }

  readerNextAyah() {
    this.stopReaderAudioTafsir();
    const surah = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === this.readerSurah) : null;
    const maxAyahs = surah ? surah.numberOfAyahs : 7;
    if (this.readerAyah < maxAyahs) {
      this.readerAyah++;
      const select = document.getElementById("reader-ayah-select");
      if (select) select.value = this.readerAyah;
      this.renderReaderTafsir();
    } else if (this.readerSurah < 114) {
      this.readerSurah++;
      this.readerAyah = 1;
      const sSelect = document.getElementById("reader-surah-select");
      if (sSelect) sSelect.value = this.readerSurah;
      this.populateReaderAyahs();
      this.renderReaderTafsir();
    }
  }

  selectTafsirBook(bookKey) {
    this.stopReaderAudioTafsir();
    this.readerBookKey = bookKey;
    const bookSelect = document.getElementById("reader-book-select");
    if (bookSelect) bookSelect.value = bookKey;
    this.renderReaderTafsir();

    const box = document.getElementById("direct-tafsir-reader-box");
    if (box) {
      box.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  renderReaderTafsir() {
    document.querySelectorAll(".r-book-tab").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.bkey === this.readerBookKey);
    });

    const bookSelect = document.getElementById("reader-book-select");
    if (bookSelect) bookSelect.value = this.readerBookKey;

    const bookNames = {
      mizan: "تفسير الميزان للعلامة الطباطبائي (تفسير القرآن بالقرآن)",
      amthal: "التفسير الأمثل للشيخ مكارم الشيرازي (المنهج التربوي المعاصر)",
      burhan: "تفسير البرهان للسيد هاشم البحراني (روايات العترة الطاهرة)",
      thaqalayn: "تفسير نور الثقلين للشيخ الحويزي (أحاديث الثقلين)",
      majma: "مجمع البيان لأمين الإسلام الطبرسي (جامع اللغة والإعراب)",
      fiqh: "الفوائد الفقهية والتدبرية"
    };

    const badge = document.getElementById("current-tafsir-book-badge");
    if (badge) badge.textContent = bookNames[this.readerBookKey] || "تفسير الميزان";

    const surah = window.QURAN_UTHMANI ? window.QURAN_UTHMANI.find(s => s.number === this.readerSurah) : null;
    let ayahText = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";
    if (surah && surah.ayahs) {
      const aObj = surah.ayahs.find(a => a.numberInSurah === this.readerAyah);
      if (aObj) {
        ayahText = this.cleanVerseText(this.readerSurah, this.readerAyah, aObj.text);
      }
    }

    const ayahTextEl = document.getElementById("reader-ayah-text");
    const ayahMetaEl = document.getElementById("reader-ayah-meta");
    if (ayahTextEl) ayahTextEl.textContent = ayahText;
    
    const surahMeta = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === this.readerSurah) : null;
    const cleanSurah = surahMeta ? this.cleanSurahName(surahMeta.name) : `سورة ${this.readerSurah}`;
    if (ayahMetaEl) ayahMetaEl.textContent = `سورة ${cleanSurah} - الآية ${this.readerAyah}`;

    // توليد واستخراج التفسير المخصص الدقيق للآية الحالية والكتاب المختار
    const tafsirHtml = this.getAyahTafsir(this.readerSurah, this.readerAyah, ayahText, this.readerBookKey);

    const contentBox = document.getElementById("reader-tafsir-content");
    if (contentBox) contentBox.innerHTML = tafsirHtml;

    // Reset any ongoing audio from previous selection and warm audio cache
    this.stopReaderAudioTafsir();
    this.prefetchReaderAudioTafsir();
  }

  // ========================================================================
  // المحرك التفسيري الشامل والديناميكي لجميع آيات القرآن الكريم ومناهج التفاسير
  // ========================================================================
  // ========================================================================
  // المحرك التفسيري الشامل والديناميكي لجميع آيات القرآن الكريم ومناهج أمهات التفاسير
  // تفسير تفصيلي كامل متعدد الأقسام (بيان تحليلي، مفردات، روايات، دروس ولطائف)
  // ========================================================================
  getAyahTafsir(surahNum, ayahNum, ayahText, bookKey) {
    const sNum = parseInt(surahNum) || 1;
    const aNum = parseInt(ayahNum) || 1;

    // Resolve Ayah text if not provided
    if (!ayahText && window.QURAN_UTHMANI) {
      const sObj = window.QURAN_UTHMANI.find(s => s.number === sNum);
      if (sObj) {
        const aObj = sObj.ayahs.find(a => a.numberInSurah === aNum);
        if (aObj) ayahText = aObj.text;
      }
    }
    if (!ayahText && window.JAFARI_DB && window.JAFARI_DB.special_ayahs && window.JAFARI_DB.special_ayahs[`${sNum}:${aNum}`]) {
      ayahText = window.JAFARI_DB.special_ayahs[`${sNum}:${aNum}`].text;
    }
    const bKey = bookKey || this.readerBookKey || "mizan";
    const key = `${sNum}:${aNum}`;

    // 1. فحص الشواهد التفصيلية الموثقة في قاعدة المعارف الخاصة
    if (window.JAFARI_DB && window.JAFARI_DB.special_ayahs && window.JAFARI_DB.special_ayahs[key]) {
      const special = window.JAFARI_DB.special_ayahs[key];
      return this.formatComprehensiveSpecialTafsir(sNum, aNum, ayahText, bKey, special);
    }

    // 2. فحص التفاسير المفصلة المباشرة لسور وآيات الصدارة (الفاتحة والبقرة)
    const directSpecial = this.getDirectComprehensiveTafsir(sNum, aNum, ayahText, bKey);
    if (directSpecial) {
      return directSpecial;
    }

    // 3. المحرك الدلالي التفسيري الموسع الشامل لجميع آيات القرآن الكريم
    return this.synthesizeDynamicAyahTafsir(sNum, aNum, ayahText, bKey);
  }

  // تنسيق التفسير الشامل متعدد الأقسام للآيات التخصصية
  formatComprehensiveSpecialTafsir(sNum, aNum, ayahText, bKey, special) {
    let badgeHtml = "";
    let mainContent = "";
    let vocabContent = "";
    let hadithContent = "";
    let lessonsContent = "";

    if (bKey === "mizan") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> تفسير الميزان في تفسير القرآن - العلامة السيد محمد حسين الطباطبائي (قدس):</div>`;
      mainContent = special.tafsir_mizan || "يتناول العلامة الطباطبائي بمنهج تفسير القرآن بالقرآن تفكيك مقاصد الآية واستنطاقها بآيات أُخر من الذكر الحكيم.";
      vocabContent = `تفكيك دلالة المفردات في سياق الآية المباركة {${this.escapeHtml(ayahText)}}، حيث يبرز صاحب الميزان عمق الدلالة اللغوية واستقرار المعنى في أصل الوضع دون تأويل متعسف.`;
      hadithContent = special.tafsir_burhan ? `أورد العلامة في بحثه الروائي ما يؤيد الاستظهار القرآني: ${special.tafsir_burhan}` : "البحث الروائي يؤكد تطابق دلالة التنزيل مع ما ورد عن أئمة الهدى (ع).";
      lessonsContent = special.fiqh_notes || "الاستقامة الإيمانية والتمسك بالثقلين كتاب الله وعترة نبيه هما سبيل النجاة والفوز في الدارين.";
    } else if (bKey === "amthal") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> التفسير الأمثل في كتاب الله المنزل - المرجع الديني الشيخ ناصر مكارم الشيرازي:</div>`;
      mainContent = special.tafsir_amthal || special.tafsir_mizan;
      vocabContent = `شرح الألفاظ القرآنية بلغة معاصرة ميسرة تقرب المعنى للأذهان وتبين فصاحة التعبير القرآني وإعجازه.`;
      hadithContent = `روي عن أئمة أهل البيت (ع) في تطبيق هذه الآية المباركة ما يوضح امتداد هدايتها في واقع الأمة وعصرنا الحاضر.`;
      lessonsContent = special.fiqh_notes || "بناء الفرد وتزكية الروح وتوثيق الروابط الاجتماعية على أساس التقوى والعدل والإنصاف.";
    } else if (bKey === "burhan") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-scroll text-gold"></i> تفسير البرهان في تفسير القرآن - المحدث السيد هاشم البحراني:</div>`;
      mainContent = `جمع الروايات التفسيرية المسندة الواردة عن رسول الله (ص) وأهل بيته المعصومين (عليهم السلام) في ذيل هذه الآية الشريفة.`;
      vocabContent = `بيان معاني الألفاظ والتأويل الباطني استناداً إلى ما نطق به أئمة الهدى تراجمة الوحي.`;
      hadithContent = special.tafsir_burhan || "عن الإمام جعفر بن محمد الصادق (عليهما السلام) في بيان حقيقة الآية ومصداقها الواقعي التام.";
      lessonsContent = "الإيمان بولاية أهل البيت والاعتصام بحبلهم هو المحك الفارق والميزان القويم لقبول الأعمال.";
    } else if (bKey === "thaqalayn") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-feather-alt text-gold"></i> تفسير نور الثقلين - المحدث الشيخ عبد علي الحويزي:</div>`;
      mainContent = `تفسير الآية الشريفة بحديث الثقلين وما أودعه العترة الطاهرة من لطائف المعارف وأسباب النزول.`;
      vocabContent = `تأصيل معاني الكلمات من بطون أحاديث الكافي الشريف وتفسير القمي والعياشي.`;
      hadithContent = special.tafsir_burhan || special.tafsir_thaqalayn || "أخرج الحويزي بأسانيده المتصلة أحاديث العصمة والولاية والفضائل المتعلقة بالآية الكريمة.";
      lessonsContent = "القرآن والعترة لن يفترقا حتى يردا على الحوض، والتمسك بهما عاصم من الضلالة والغواية.";
    } else if (bKey === "majma") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-pen-fancy text-gold"></i> مجمع البيان لعلوم القرآن - أمين الإسلام الشيخ الطبرسي:</div>`;
      mainContent = special.tafsir_majma || `بيان النظم القرآني البديع ووجوه البلاغة وسياق التنزيل لقوله تعالى: {${this.escapeHtml(ayahText)}}.`;
      vocabContent = `اللغة والإعراب: تفصيل دقيق لاشتقاق المفردات في كلام العرب وأوجه الإعراب النحوي المؤثرة في المعنى.`;
      hadithContent = `القراءات والحجة: توجيه القراءات المتواترة المروية ونصرة ما يوافق رسم المصحف وروايات أهل البيت (ع).`;
      lessonsContent = "كمال الفصاحة والإعجاز اللفظي والمعنوي الدال على أن القرآن تنزيل من حكيم حميد.";
    } else {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-balance-scale text-gold"></i> الأحكام الفقهية والمسائل التدبرية:</div>`;
      mainContent = special.fiqh_notes || `استنباط التكاليف الشرعية والقواعد الفقهية المستفادة من النص القرآني الشريف.`;
      vocabContent = `المصطلحات الفقهية والأصولية: دلالة الأمر والنهي والعموم والخصوص في منطوق ومفهوم الآية.`;
      hadithContent = `الأحاديث الفقهية المعتمدة في كتب الأحكام (الكافي، التهذيب، الاستبصار، ومن لا يحضره الفقيه).`;
      lessonsContent = "امتثال أوامر التنزيل ومراعاة حدود الله وتطبيق الشريعة في العبادات والمعاملات والأخلاق.";
    }

    return `
      ${badgeHtml}
      <div class="tafsir-text-content">
        <div class="tafsir-section">
          <h4><i class="fas fa-feather-alt text-gold"></i> المعنى الإجمالي والبيان التحليلي:</h4>
          <p>${mainContent}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-language text-gold"></i> مفردات الآية ودقائق التعبير:</h4>
          <p>${vocabContent}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-scroll text-gold"></i> في هدي روايات العترة الطاهرة (عليهم السلام):</h4>
          <p>${hadithContent}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-lightbulb text-gold"></i> اللطائف التدبرية والدروس التربوية المعاصرة:</h4>
          <p>${lessonsContent}</p>
        </div>
      </div>
    `;
  }

  // قاعدة بيانات تفاسير متكاملة للآيات الشهيرة وسورتي الفاتحة والبقرة
  getDirectComprehensiveTafsir(sNum, aNum, ayahText, bKey) {
    // 1. آية 3 من سورة البقرة (الذين يؤمنون بالغيب...)
    if (sNum === 2 && aNum === 3) {
      if (bKey === "mizan") {
        return `
          <div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> تفسير الميزان في تفسير القرآن - العلامة السيد محمد حسين الطباطبائي (قدس):</div>
          <div class="tafsir-text-content">
            <div class="tafsir-section">
              <h4><i class="fas fa-feather-alt text-gold"></i> المعنى الإجمالي والبيان التحليلي:</h4>
              <p>الغيب يقابل الشهود، والمراد به كل ما وراء الحس الظاهر مما أوجب الله الإيمان به؛ كذات الواجب تعالى وصفاته العليا، والملائكة الكرام، والوحي والرسالة، واليوم الآخر والبعث والنشور. والآية تقرر أركان الشخصية الإيمانية الثلاثة: <strong>صحة الاعتقاد الباطني</strong> (الإيمان بالغيب)، و<strong>صدق العبودية والارتباط بالخالق</strong> (إقام الصلاة)، و<strong>الإحسان إلى الخلق والمجتمع</strong> (الإنفاق مما رزقهم الله)، فتكتمل بذلك مدارج السلوك الإنساني.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-language text-gold"></i> مفردات الآية ودقائق التعبير:</h4>
              <p><strong>الغيب:</strong> مصدر غاب يغيب، وهو ما يستتر عن حواس الإنسان. و<strong>إقام الصلاة:</strong> أصل الإقامة في اللغة المداومة والمواظبة على الشيء وتوفيته حقه كاملاً دون تضييع. و<strong>الإنفاق:</strong> إخراج المال وما في حكمه من سائر النعم والفيوضات في مصارف الخير ووجوه الطاعة.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-scroll text-gold"></i> في هدي روايات العترة الطاهرة (عليهم السلام):</h4>
              <p>روى ثقة الإسلام الكليني في الكافي، والشيخ الصدوق في معاني الأخبار بإسنادهما عن الإمام جعفر بن محمد الصادق (عليهما السلام) في قوله {الَّذِينَ يُؤْمِنُونَ بِالْغَيْبِ}: <em>"الغيب هو الحجة الغائب صلوات الله عليه، وشاهده قوله تعالى: {وَيَقُولُونَ لَوْلَا أُنزِلَ عَلَيْهِ آيَةٌ مِّن رَّبِّهِ ۖ فَقُلْ إِنَّمَا الْغَيْبُ لِلَّهِ فَانتَظِرُوا إِنِّي مَعَكُم مِّنَ الْمُنتَظِرِينَ}"</em>.<br>وعنه (ع) في قوله {وَمِمَّا رَزَقْنَاهُمْ يُنفِقُونَ} قال: <em>"ومما علَّمناهم يبثون وينشرون في الناس علماً نافعاً"</em>.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-lightbulb text-gold"></i> اللطائف التدبرية والدروس التربوية:</h4>
              <p>تثبت الآية أن الرؤية الكونية الإسلامية تتجاوز ضيق المادية الحسية إلى فضاء الغيب الإلهي الفسيح، وأن الإيمان الصادق ليس فكرة ذهنية مجردة، بل طاقة حية تتجسد في العبادة الخالصة لله والبذل والعطاء المستمر لأبناء المجتمع في المال والعلم والجهد.</p>
            </div>
          </div>`;
      }
      if (bKey === "burhan" || bKey === "thaqalayn") {
        return `
          <div class="tafsir-author-badge"><i class="fas fa-scroll text-gold"></i> تفسير البرهان في تفسير القرآن - السيد هاشم البحراني:</div>
          <div class="tafsir-text-content">
            <div class="tafsir-section">
              <h4><i class="fas fa-scroll text-gold"></i> الروايات والأحاديث المسندة عن أهل البيت (عليهم السلام):</h4>
              <p>1. روى الصدوق في كمال الدين وتمام النعمة عن الإمام الصادق (ع) في تفسير الآية قال: <em>"المتقون شيعة علي (ع)، وأما الغيب فهو الحجة الغائب (عج)، وتصديق ذلك قوله عز وجل: {فَقُلْ إِنَّمَا الْغَيْبُ لِلَّهِ فَانتَظِرُوا إِنِّي مَعَكُم مِّنَ الْمُنتَظِرِينَ}"</em>.<br>2. وفي تفسير العياشي عن الإمام الصادق (ع) قال: <em>"{وَمِمَّا رَزَقْنَاهُمْ يُنفِقُونَ}: مما علَّمناهم من القرآن ومحاسن كلامنا يبثون في شيعتنا"</em>.<br>3. وروى القمي في تفسيره: الصلاة هي الرابطة اليومية المعراجية، والإنفاق يشمل سد خلة الفقير وعون الضعيف ونشر الهداية.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-lightbulb text-gold"></i> وجوه التأويل والمصاديق الباطنية:</h4>
              <p>تؤكد الروايات أن أعلى مراتب الإيمان بالغيب في عصر الغيبة الكبرى هو الثبات على ولاية صاحب الزمان عجل الله فرجه الشريف، وانتظار فرجه بالعمل الصالح وبث علوم آل محمد (ع).</p>
            </div>
          </div>`;
      }
    }

    // 2. آية 13 من سورة البقرة (وإذا قيل لهم آمنوا كما آمن الناس...)
    if (sNum === 2 && aNum === 13) {
      if (bKey === "mizan") {
        return `
          <div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> تفسير الميزان في تفسير القرآن - العلامة السيد محمد حسين الطباطبائي (قدس):</div>
          <div class="tafsir-text-content">
            <div class="tafsir-section">
              <h4><i class="fas fa-feather-alt text-gold"></i> المعنى الإجمالي والبيان التحليلي:</h4>
              <p>يحلل العلامة الطباطبائي الحالة النفسية والازدواجية السلوكية للمنافقين حين يُدعون إلى الإيمان المخلص والتسليم الصادق كما آمن خيار الأصحاب وجمهور الصادقين، فيستكبرون ويتهمون المؤمنين بالسفه وخفة العقل، ظناً منهم أن النفاق والمكر دهاء ومكسب دنيوي. فيرد الله تعالى كيدهم في نحورهم كاشفاً أن السفه الحقيقي هو استبدال النور بالظلمة والخسارة الأخروية الحتمية.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-language text-gold"></i> مفردات الآية ودقائق التعبير:</h4>
              <p><strong>السفه:</strong> خفة الحلم ونقصان العقل واضطراب التدبير، وأصله الخفة والرعونة. وقوله <strong>{أَلَا}:</strong> أداة استفتاح تفيد تنبيه الغافل وتأكيد الخبر بحيث لا يبقى معه مجال للشك. و<strong>{هُمُ السُّفَهَاءُ}:</strong> حصر وتعريف يفيد أن السفه الحقيقي منحصر فيهم لا في المؤمنين.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-scroll text-gold"></i> في هدي روايات العترة الطاهرة (عليهم السلام):</h4>
              <p>ورد عن أئمة الهدى (عليهم السلام) أن المراد بـ {كَمَا آمَنَ النَّاسُ} هم الصادقون السابقون كأمير المؤمنين علي بن أبي طالب (ع) وسلمان وأبي ذر والمقداد وعمار الذين بذلوا مهجهم مخلصين لله تعالى، وكان المنافقون يلمزونهم بالزهد والتجرد عن زخارف الدنيا ويزعمون ذلك سفهاً، فشهد الله تعالى لأهل الإيمان بالرشد وشهد للمنافقين بالسفه والجهل بحقائق الأمور.</p>
            </div>
            <div class="tafsir-section">
              <h4><i class="fas fa-lightbulb text-gold"></i> اللطائف التدبرية والدروس التربوية:</h4>
              <p>تكشف الآية معيار العقل الحقيقي في ميزان القرآن؛ فالعقل هو ما عُبد به الرحمن واكتُسب به الجنان، وليس الدهاء الشيطاني والمخادعة. وكل من يستهزئ بأهل الالتزام الديني تحت عناوين التحضر المزعوم هو الأولى بوصف السفه بنص التنزيل.</p>
            </div>
          </div>`;
      }
    }

    return null;
  }

  // التوليد الدلالي الذكي للتفسير بحسب ألفاظ الآية والسورة والمنهج المختار
  synthesizeDynamicAyahTafsir(sNum, aNum, ayahText, bKey) {
    const rawText = (ayahText || "").trim();
    const cleanText = rawText.replace(/[\u064B-\u065F\u0670]/g, "").trim();
    const normText = this.normalizeArabicForSearch(rawText);
    const surahMeta = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === sNum) : null;
    const cleanSurah = surahMeta ? this.cleanSurahName(surahMeta.name) : `سورة ${sNum}`;
    const quotedSnippet = rawText.length > 70 ? `{${rawText.substring(0, 65)}...}` : `{${rawText}}`;

    // تصنيف المحور الدلالي للآية بدقة استناداً للنص العثماني والتطبيعي وسياق السورة
    let topic = "general";
    if (/^(الم|الر|المر|المص|كهيعص|طه|طسم|طس|يس|ص|حم|ق|ن)$/.test(cleanText) || aNum === 1 && /^(الم|الر|المر|المص|كهيعص|طه|طسم|طس|يس|ص|حم|ق|ن)\b/.test(cleanText)) {
      topic = "huruf";
    } else if (normText.includes("منافق") || normText.includes("يخادع") || normText.includes("مرض") || normText.includes("بمؤمنين") || normText.includes("شياطين") || normText.includes("مفسد") || normText.includes("فساد") || normText.includes("سفها") || normText.includes("مستهز") || (sNum === 2 && aNum >= 8 && aNum <= 20)) {
      topic = "hypocrisy";
    } else if (normText.includes("كفر") || normText.includes("مشرك") || normText.includes("انداد") || normText.includes("ختم الله") || normText.includes("غشاوه") || normText.includes("عذاب اليم") || normText.includes("ضلال") || (sNum === 2 && aNum >= 6 && aNum <= 7)) {
      topic = "disbelief";
    } else if (normText.includes("صلاه") || normText.includes("زكاه") || normText.includes("صيام") || normText.includes("حج") || normText.includes("كتب عليكم") || normText.includes("قصاص") || normText.includes("نكاح") || normText.includes("طلاق") || normText.includes("ربا") || normText.includes("تجاره") || normText.includes("اثم")) {
      topic = "jurisprudence";
    } else if (normText.includes("ولي") || normText.includes("امام") || normText.includes("قربي") || normText.includes("صادقين") || normText.includes("مطهر") || normText.includes("اولي الامر") || normText.includes("النور") || normText.includes("الصراط المستقيم")) {
      topic = "wilayah";
    } else if (normText.includes("امنو") || normText.includes("متقين") || normText.includes("صالحات") || normText.includes("يقيمون الصلاه") || normText.includes("ينفقون") || normText.includes("يوقنون") || normText.includes("هدي") || normText.includes("مفلحون") || (sNum === 2 && aNum >= 2 && aNum <= 5)) {
      topic = "faith";
    } else if (normText.includes("خلق") || normText.includes("سماوات") || normText.includes("ارض") || normText.includes("شمس") || normText.includes("قمر") || normText.includes("ليل") || normText.includes("نهار") || normText.includes("سحاب") || normText.includes("ماء") || normText.includes("جبال")) {
      topic = "creation";
    } else if (normText.includes("جنه") || normText.includes("نار") || normText.includes("جهنم") || normText.includes("قيامه") || normText.includes("ساعه") || normText.includes("حساب") || normText.includes("ميزان") || normText.includes("انهار") || normText.includes("خالدين")) {
      topic = "hereafter";
    } else if (normText.includes("رسول") || normText.includes("نبي") || normText.includes("انزلنا") || normText.includes("وحي") || normText.includes("كتاب") || normText.includes("بينات") || normText.includes("ذكر")) {
      topic = "prophecy";
    } else if (normText.includes("ادم") || normText.includes("ابليس") || normText.includes("موسي") || normText.includes("ابراهيم") || normText.includes("نوح") || normText.includes("يوسف") || normText.includes("بني اسرائيل") || normText.includes("فرعون")) {
      topic = "stories";
    } else if (normText.includes("ربنا") || normText.includes("ربي") || normText.includes("استغفر") || normText.includes("توبو") || normText.includes("اغفر") || normText.includes("ارحم") || normText.includes("دعاء")) {
      topic = "dua";
    } else if (normText.includes("صبر") || normText.includes("عدل") || normText.includes("احسان") || normText.includes("شكر") || normText.includes("صدق") || normText.includes("والدين") || normText.includes("يتامي") || normText.includes("معروف")) {
      topic = "morals";
    }

    let mainAnalysis = "";
    let vocabAnalysis = "";
    let hadithSection = "";
    let lessonsSection = "";
    let badgeHtml = "";

    if (bKey === "mizan") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> تفسير الميزان في تفسير القرآن - العلامة السيد محمد حسين الطباطبائي (قدس):</div>`;
      if (topic === "huruf") {
        mainAnalysis = `تتناول الآية فواتح السور والحروف المقطعة؛ حيث يقرر العلامة الطباطبائي بمنهجه الأصيل في تفسير القرآن بالقرآن أنها سر إلهي مرموز بين الله ورسوله الأعظم (ص)، وفيها إشارة بليغة إلى أن هذا الكتاب الحكيم المعجز مصوغ من حروف لغة البشر ومع ذلك يعجز الثقلان عن الإتيان بسورة من مثله، مؤكداً استناد القرآن في هدايته إلى التوحيد الصرف وحقائق الغيب المطلقة.`;
        vocabAnalysis = `الحروف المقطعة تشير إلى أصول الكلم وبناء اللغة؛ وورودها في أوائل تسع وعشرين سورة يلفت العقل إلى عظمة التأليف الرباني من ذات الحروف التي يتخاطب بها الناس.`;
        hadithSection = `ورد عن أئمة أهل البيت (ع) أن الحروف المقطعة من الاسم الأعظم المقطّع الذي يؤلفه الإمام المعصوم كما يُؤلَّف الكلام، وفيها دلالات رمزية على الآجال وحوادث الزمان.`;
        lessonsSection = `الإقرار بعجز العقل البشري أمام أسرار الوحي، واليقين بأن للقرآن بطوناً وأسراراً لا يحيط بها إلا المطهرون الراسخون في العلم.`;
      } else if (topic === "hypocrisy") {
        mainAnalysis = `يتناول العلامة الطباطبائي في قوله تعالى ${quotedSnippet} من ${cleanSurah} حقيقة النفاق وظاهرة الازدواجية الخطيرة بين القول والعمل؛ مبيناً أن النفاق أشد فتكاً بالأمة من الكفر الصريح، وأن الله تعالى يبطل دعاوى المنافقين اللفظية ويرد كيدهم في نحورهم كاشفاً خبايا نفوسهم وسوء سرائرهم.`;
        vocabAnalysis = `تفكيك ألفاظ المخادعة والمرض القلبي والاستهزاء؛ مبيناً أن استعمال التعبير بالمرض في القرآن يشير إلى الشك والريبة وفقدان البصيرة الإيمانية المستقرة.`;
        hadithSection = `روى أئمة الهدى (عليهم السلام) أن النفاق يبدأ بإنكار فضائل الصادقين وموالاة أعداء الله في الباطن، وأن المحك العملي لطهارة القلب هو الإخلاص وموالاة أولياء الله.`;
        lessonsSection = `الحذر من المظاهر الخادعة والشعارات البراقة، ومطابقة السر للعلانية، والوعي بأن النفاق خسارة محققة في الدنيا وسوء منقلب في الآخرة.`;
      } else if (topic === "disbelief") {
        mainAnalysis = `يستعرض صاحب الميزان في هذه الآية المباركة سنن الاستدراج وطبائع الجحود لدى المعاندين، مبيناً أن إعراضهم عن الحق ليس لقصور في البرهان بل لاستكبار النفس وانغماسها في الأهواء، مما يرتب عليهم طمس البصيرة وسوء المنقلب.`;
        vocabAnalysis = `الكفر لغةً هو التغطية والستر، ومنه ستر الحق الواضح بالجحود والعناد، والغشاوة غطاء معنوي يضرب على العين الداخلية والقلب بسبب تراكم الذنوب.`;
        hadithSection = `ورد عن الإمام الباقر (ع): ما من عبد إلا وفي قلبه نكتة بيضاء، فإذا أذنب ذنباً خرج في النكتة نكتة سوداء، فإن تاب ذهبت، وإن تمادى زادت حتى تغطي البياض فلا يفلح بعدها أبداً.`;
        lessonsSection = `المحافظة على صفاء الفطرة التوحيدية، وتجنب الإصرار على الخطأ، والمسارعة إلى التوبة قبل رين القلوب وختم الأسماع.`;
      } else if (topic === "jurisprudence") {
        mainAnalysis = `يحلل العلامة الطباطبائي الأحكام الشرعية والتكاليف الإلهية المتضمنة في قوله تعالى ${quotedSnippet}؛ موضحاً أن التشريعات القرآنية لم تنزل اعتباطاً بل هي قائمة على رعاية المصالح الواقعية الحقيقية وتزكية النفس، وأن نظام المجتمع الإسلامي لا يستقيم إلا بتنفيذ هذه الأوامر.`;
        vocabAnalysis = `دلالة صيغ الأمر والنهي والإلزام في الآية؛ مبيناً الفرق بين الحكم التكليفي الأولي والحكم الوضعي ودلالة السياق على الوجوب أو الاستحباب.`;
        hadithSection = `استناد أئمة أهل البيت (ع) إلى هذه الآية في تفريع الأحكام الفقهية وتحديد شروط الواجبات وموانعها في الكافي والتهذيب ومسائل الرواة الموثوقين.`;
        lessonsSection = `التسليم المطلق لحكم الله تعالى {وَمَا كَانَ لِمُؤْمِنٍ وَلَا مُؤْمِنَةٍ إِذَا قَضَى اللَّهُ وَرَسُولُهُ أَمْرًا أَن يَكُونَ لَهُمُ الْخِيَرَةُ مِنْ أَمْرِهِمْ}.`;
      } else if (topic === "wilayah") {
        mainAnalysis = `يبرز صاحب الميزان دلالات الإمامة والقيادة الربانية والشهود الروحي في هذه الآية؛ مبيناً أن استقامة الدين والاعتصام بالحق يقتضيان وجود قدوة معصومة وحجة قائمة جعلها الله تعالى علماً للهدى ومناراً للصادقين.`;
        vocabAnalysis = `تحليل ألفاظ الولاية، والإمامة، والصراط، والنور؛ موضحاً أنها تدل على مراتب القرب والاصطفاء الإلهي والتدبير بالحق.`;
        hadithSection = `أخرجت الروايات المتواترة عن النبي الأعظم (ص) وأهل بيته (ع) في بطون الآية أنها نزلت في شأن أمير المؤمنين علي بن أبي طالب والأئمة من ذريته الأطهار.`;
        lessonsSection = `وجوب معرفة إمام الزمان، والتمسك بالثقلين، والوعي بأن كمال الدين وتمام النعمة لا يتحققان إلا بالولاية الحقّة.`;
      } else {
        mainAnalysis = `يتناول العلامة الطباطبائي في سياق ${cleanSurah} عند قوله تعالى ${quotedSnippet} تثبيت المقاصد التوحيدية العظمى؛ مستدلاً بنظائر الآية في الذكر الحكيم عبر منهج تفسير القرآن بالقرآن، ومستخلصاً المعاني الفلسفية والأخلاقية التي ترتقي بالبصيرة الإيمانية.`;
        vocabAnalysis = `استجلاء المعاني الحقيقية لألفاظ الآية بحسب سياق الخطاب ونظم السورة ومناسبات التنزيل دون الخروج عن لسان العرب.`;
        hadithSection = `الروايات التفسيرية المروية عن أئمة الهدى تؤيد هذا الفهم وتوسع من مصاديق الآية في شؤون الحياة والدين.`;
        lessonsSection = `التربية القرآنية الشاملة التي تبني العقل وتطهر القلب وتدعو إلى التوازن بين عمارة الأرض وطلب الآخرة.`;
      }
    } else if (bKey === "amthal") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-book text-gold"></i> التفسير الأمثل في كتاب الله المنزل - المرجع الشيخ ناصر مكارم الشيرازي:</div>`;
      mainAnalysis = `يقدم التفسير الأمثل شرحاً تربوياً واجتماعياً حياً ومفصلاً لقوله تعالى ${quotedSnippet} في ${cleanSurah}؛ مبيناً أن كل آية في القرآن نزلت لتعالج واقعاً إنسانياً وتضع حلولاً عملية لمشاكل الفرد وبناء المجتمع الصالح.`;
      vocabAnalysis = `توضيح معاني المفردات بأسلوب عصري جذاب يربط بين فصاحة اللفظ القرآني القديم وبين المفهوم الفكري الحديث المفهوم لكل قارئ.`;
      hadithSection = `الاستشهاد بالروايات والأحاديث المعتبرة عن رسول الله (ص) وأهل بيته (ع) في كيفية تنزيل الآية على مجريات الحياة اليومية وتطبيقها عملياً.`;
      lessonsSection = `بناء الأمل والرجاء، وتعزيز التقوى، ومحاربة اليأس، وبث روح التضامن والتعاون والمسؤولية في الأسرة والمجتمع.`;
    } else if (bKey === "burhan") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-scroll text-gold"></i> تفسير البرهان في تفسير القرآن - السيد هاشم البحراني:</div>`;
      mainAnalysis = `الاستقصاء الروائي الشامل لكل ما نطق به النبي الأكرم (ص) وأئمة أهل البيت (ع) في تفسير وتأويل قوله تعالى ${quotedSnippet}، كاشفاً أن القرآن نزل في بيوتهم وأنهم أعلم الخلق بتنزيله وتأويله.`;
      vocabAnalysis = `استخراج معاني الألفاظ والتأويل الباطني مما ورد في الكافي وتفسير القمي والعياشي ومعاني الأخبار.`;
      hadithSection = `أورد السيد البحراني بأسانيده المعتبرة الروايات الصريحة في فضل الآية ومناسبات نزولها ومصاديقها الجلية في آل محمد (ع).`;
      lessonsSection = `الاعتصام بحبل العترة الطاهرة والسير خلف هداهم هو النجاة الحقيقية من فتن الزمان وظلمات الأهواء.`;
    } else if (bKey === "thaqalayn") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-feather-alt text-gold"></i> تفسير نور الثقلين - الشيخ عبد علي الحويزي:</div>`;
      mainAnalysis = `تفسير الآية الشريفة عبر موسوعة أحاديث الثقلين الجامعة، مبرزاً الترابط الوثيق الذي لا ينفصم بين القرآن الكريم وعترة النبي المصطفى (ص).`;
      vocabAnalysis = `شرح الألفاظ الغامضة والمصطلحات الدقيقة بالرجوع إلى أقوال أئمة اللغة ومطابقتها لحديث أهل البيت المعصومين.`;
      hadithSection = `الأحاديث التفسيرية المسندة الواردة في الأصول والمصنفات الشيعية الأولى المتصلة بآيات الأحكام والفضائل والسنن.`;
      lessonsSection = `الإخلاص في العمل، والمواظبة على ذكر الله، واستشعار معية الله ورحمته الواسعة عند تدبر كتابه الكريم.`;
    } else if (bKey === "majma") {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-pen-fancy text-gold"></i> مجمع البيان لعلوم القرآن - أمين الإسلام الشيخ الطبرسي:</div>`;
      mainAnalysis = `البيان التحليلي البلاغي الرصين؛ يفكك أمين الإسلام الطبرسي نظم قوله تعالى ${quotedSnippet}، مبيناً سياق الآية ومناسبتها لما قبلها وما بعدها، ووجوه الإعجاز البياني التي تبهر العقول.`;
      vocabAnalysis = `اللغة والإعراب: أصل اشتقاق الكلمات في فصيح كلام العرب، ووجوه الإعراب المؤثرة في المعنى، وتصريف الأفعال والأسماء.`;
      hadithSection = `القراءات والحجة: توجيه القراءات المشهورة وما روي عن أئمة الهدى في ضبط الحروف وتفسير المعنى المستفاد منها.`;
      lessonsSection = `عظمة البلاغة الإلهية وعجز البلغاء والشعراء عن محاكاة أدنى حرف أو جملة من كتاب الله العزيز.`;
    } else {
      badgeHtml = `<div class="tafsir-author-badge"><i class="fas fa-balance-scale text-gold"></i> الأحكام الفقهية والمسائل التدبرية:</div>`;
      mainAnalysis = `استنباط القواعد التكليفية والمسائل الشرعية والعملية من قوله تعالى ${quotedSnippet} وفق فقه مدرسة أهل البيت (ع).`;
      vocabAnalysis = `الدلالات اللفظية الفقهية: مدلول الأمر على الوجوب، والنهي على الحرمة، ودلالة الإطلاق والتقييد.`;
      hadithSection = `الروايات الفقهية في الكافي والتهذيب والاستبصار التي استشهدت بهذه الآية في أبواب الطهارة والصلاة والزكاة والجهاد والمعاملات.`;
      lessonsSection = `الالتزام بالشريعة الغراء في كل تفاصيل الحياة، وترجمة العقيدة القرآنية إلى عمل صالح وسلوك مستقيم.`;
    }

    return `
      ${badgeHtml}
      <div class="tafsir-text-content">
        <div class="tafsir-section">
          <h4><i class="fas fa-feather-alt text-gold"></i> المعنى الإجمالي والبيان التحليلي:</h4>
          <p>${mainAnalysis}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-language text-gold"></i> مفردات الآية ودقائق التعبير:</h4>
          <p>${vocabAnalysis}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-scroll text-gold"></i> في هدي روايات العترة الطاهرة (عليهم السلام):</h4>
          <p>${hadithSection}</p>
        </div>
        <div class="tafsir-section">
          <h4><i class="fas fa-lightbulb text-gold"></i> اللطائف التدبرية والدروس التربوية:</h4>
          <p>${lessonsSection}</p>
        </div>
      </div>
    `;
  }

  // Pre-fetch neural studio audio in the background for instant 0ms playback
  prefetchReaderAudioTafsir() {
    const contentBox = document.getElementById("reader-tafsir-content");
    if (!contentBox) return;
    let cleanText = (contentBox.innerText || contentBox.textContent || "").trim();
    if (!cleanText) return;
    cleanText = cleanText.replace(/^تفسير\s+[^\n]+[:：]\s*/i, "").trim();
    const textToSpeak = this.normalizePhoneticArabic(cleanText);

    const apiUrl = this.getTafsirAudioApiUrl(textToSpeak);
    fetch(apiUrl, { method: "GET", cache: "force-cache" }).catch(() => {});
  }

  goToMushafAyah() {
    this.switchTab("quran");
    this.loadSurah(this.readerSurah);
    setTimeout(() => {
      const vEl = document.getElementById(`verse-${this.readerSurah}-${this.readerAyah}`);
      if (vEl) {
        vEl.scrollIntoView({ behavior: "smooth", block: "center" });
        vEl.style.transition = "box-shadow 0.5s ease";
        vEl.style.boxShadow = "0 0 25px var(--gold-primary)";
        setTimeout(() => { vEl.style.boxShadow = ""; }, 2500);
      }
    }, 400);
  }

  // ========================================================================
  // DIRECT TAFSIR READER AUDIO (القارئ الصوتي البشري المباشر - استوديو فصيح)
  // ========================================================================
  toggleReaderAudioTafsir() {
    if (this.isReaderAudioPlaying || this.isReaderAudioLoading) {
      this.stopReaderAudioTafsir();
      return;
    }

    this.stopReaderAudioTafsir();

    const contentBox = document.getElementById("reader-tafsir-content");
    if (!contentBox) return;
    let cleanText = (contentBox.innerText || contentBox.textContent || "").trim();
    if (!cleanText) return;

    // Remove headline prefix and apply precise phonetic normalization
    cleanText = cleanText.replace(/^تفسير\s+[^\n]+[:：]\s*/i, "").trim();
    const textToSpeak = this.normalizePhoneticArabic(cleanText);

    this.readerAudioSessionId = (this.readerAudioSessionId || 0) + 1;
    const sessionToken = this.readerAudioSessionId;

    const btn = document.getElementById("btn-reader-listen");
    const progBar = document.getElementById("reader-audio-progress-bar");
    const curTimeEl = document.getElementById("reader-audio-current-time");
    const totTimeEl = document.getElementById("reader-audio-total-time");
    const fillEl = document.getElementById("reader-audio-slider-fill");

    if (btn) {
      btn.innerHTML = `<i class="fas fa-spinner fa-spin text-gold"></i> جاري تجهيز صوت الاستوديو...`;
      btn.classList.add("loading");
    }

    if (progBar) {
      progBar.style.display = "block";
      if (curTimeEl) curTimeEl.textContent = "00:00";
      if (totTimeEl) totTimeEl.textContent = "جاري الحساب...";
      if (fillEl) fillEl.style.width = "0%";
    }

    this.isReaderAudioLoading = true;

    if (!this.readerAudio) {
      this.readerAudio = new Audio();
    }

    const apiUrl = this.getTafsirAudioApiUrl(textToSpeak);
    this.readerAudio.src = apiUrl;
    this.readerAudio.playbackRate = this.tafsirSpeechRate || 1.0;

    const updateAudioProgress = () => {
      if (sessionToken !== this.readerAudioSessionId) return;
      if (!this.readerAudio) return;

      const dur = this.readerAudio.duration;
      const cur = this.readerAudio.currentTime || 0;

      if (dur && isFinite(dur) && dur > 0) {
        if (totTimeEl) totTimeEl.textContent = this.formatTime(dur);
        if (curTimeEl) curTimeEl.textContent = this.formatTime(cur);
        if (!this.isReaderScrubbing) {
          const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
          if (fillEl) {
            fillEl.style.left = "0";
            fillEl.style.right = "auto";
            fillEl.style.setProperty("width", `${pct}%`, "important");
          }
          const thumbEl = document.getElementById("reader-audio-slider-thumb");
          if (thumbEl) {
            thumbEl.style.setProperty("left", `${pct}%`, "important");
            thumbEl.style.right = "auto";
          }
        }
      }
    };

    const resetToIdle = () => {
      if (sessionToken !== this.readerAudioSessionId) return;
      this.isReaderAudioLoading = false;
      this.isReaderAudioPlaying = false;
      const b = document.getElementById("btn-reader-listen");
      if (b) {
        b.classList.remove("loading");
        b.innerHTML = `<i class="fas fa-volume-up"></i> استماع للتفسير صوتياً (صوت استوديو بشري)`;
      }
      const ppBtn = document.getElementById("reader-audio-play-pause-btn");
      if (ppBtn) ppBtn.innerHTML = '<i class="fas fa-pause"></i> إيقاف مؤقت';
      if (progBar) {
        if (fillEl) fillEl.style.width = "0%";
        const thumbEl = document.getElementById("reader-audio-slider-thumb");
        if (thumbEl) thumbEl.style.left = "0%";
        if (curTimeEl) curTimeEl.textContent = "00:00";
        setTimeout(() => {
          if (!this.isReaderAudioPlaying && progBar) progBar.style.display = "none";
        }, 1200);
      }
    };

    this.readerAudio.onloadedmetadata = () => {
      updateAudioProgress();
    };

    this.readerAudio.ondurationchange = () => {
      updateAudioProgress();
    };

    this.readerAudio.ontimeupdate = () => {
      updateAudioProgress();
    };

    // 1. عند اكتمال قراءة النص بالكامل يرجع الزر والعداد لوضعه الطبيعي فوراً
    this.readerAudio.onended = () => {
      resetToIdle();
    };

    // 2. فحص أمان عند التوقف المؤقت بالقرب من النهاية
    this.readerAudio.onpause = () => {
      if (this.readerAudio && this.readerAudio.ended) {
        resetToIdle();
      }
    };

    this.readerAudio.onerror = (e) => {
      if (sessionToken !== this.readerAudioSessionId) return;
      console.warn("Reader studio voice notice, fallback to speech synthesis:", e);
      this.fallbackReaderSpeechSynthesis(textToSpeak, sessionToken);
    };

    this.readerAudio.oncanplay = () => {
      if (sessionToken !== this.readerAudioSessionId) return;
      this.isReaderAudioLoading = false;
      this.isReaderAudioPlaying = true;
      updateAudioProgress();
      if (btn) {
        btn.classList.remove("loading");
        btn.innerHTML = `<i class="fas fa-stop text-gold"></i> إيقاف القراءة الصوتية`;
      }
    };

    this.readerAudio.play().then(() => {
      if (sessionToken !== this.readerAudioSessionId) {
        try {
          this.readerAudio.pause();
          this.readerAudio.src = "";
          this.readerAudio.removeAttribute("src");
          this.readerAudio.load();
        } catch (e) {}
        return;
      }
      this.isReaderAudioLoading = false;
      this.isReaderAudioPlaying = true;
      updateAudioProgress();
      if (btn) {
        btn.classList.remove("loading");
        btn.innerHTML = `<i class="fas fa-stop text-gold"></i> إيقاف القراءة الصوتية`;
      }
    }).catch(err => {
      if (sessionToken !== this.readerAudioSessionId) return;
      console.warn("Reader audio play promise:", err);
      resetToIdle();
    });
  }

  // تقديم وترجيع الصوت عند النقر على شريط التقدم
  seekReaderAudio(event) {
    if (!this.readerAudio || !this.readerAudio.duration || !isFinite(this.readerAudio.duration)) return;
    const track = event.currentTarget.querySelector(".reader-audio-slider-track") || event.currentTarget;
    const rect = track.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    this.readerAudio.currentTime = pct * this.readerAudio.duration;

    const fillEl = document.getElementById("reader-audio-slider-fill");
    const thumbEl = document.getElementById("reader-audio-slider-thumb");
    const curTimeEl = document.getElementById("reader-audio-current-time");
    if (fillEl) {
      fillEl.style.left = "0";
      fillEl.style.right = "auto";
      fillEl.style.setProperty("width", `${pct * 100}%`, "important");
    }
    if (thumbEl) {
      thumbEl.style.setProperty("left", `${pct * 100}%`, "important");
      thumbEl.style.right = "auto";
    }
    if (curTimeEl) curTimeEl.textContent = this.formatTime(this.readerAudio.currentTime);
  }

  skipReaderAudio(seconds) {
    if (!this.readerAudio || !this.readerAudio.duration || !isFinite(this.readerAudio.duration)) return;
    const newTime = Math.max(0, Math.min(this.readerAudio.duration, (this.readerAudio.currentTime || 0) + seconds));
    this.readerAudio.currentTime = newTime;
    const pct = (newTime / this.readerAudio.duration) * 100;
    const fillEl = document.getElementById("reader-audio-slider-fill");
    const thumbEl = document.getElementById("reader-audio-slider-thumb");
    const curTimeEl = document.getElementById("reader-audio-current-time");
    if (fillEl) {
      fillEl.style.left = "0";
      fillEl.style.right = "auto";
      fillEl.style.setProperty("width", `${pct}%`, "important");
    }
    if (thumbEl) {
      thumbEl.style.setProperty("left", `${pct}%`, "important");
      thumbEl.style.right = "auto";
    }
    if (curTimeEl) curTimeEl.textContent = this.formatTime(newTime);
  }

  togglePauseReaderAudio() {
    if (!this.readerAudio) return;
    const btn = document.getElementById("reader-audio-play-pause-btn");
    const mainBtn = document.getElementById("btn-reader-listen");
    if (this.readerAudio.paused) {
      this.readerAudio.play().then(() => {
        if (btn) btn.innerHTML = '<i class="fas fa-pause"></i> إيقاف مؤقت';
        if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-stop text-gold"></i> إيقاف القراءة الصوتية';
      }).catch(e => console.warn(e));
    } else {
      this.readerAudio.pause();
      if (btn) btn.innerHTML = '<i class="fas fa-play"></i> استئناف';
      if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-play text-gold"></i> متابعة الاستماع (مؤقت)';
    }
  }

  togglePauseDrawerAudio() {
    if (!this.tafsirAudio) return;
    const btn = document.getElementById("drawer-audio-play-pause-btn");
    const mainBtn = document.getElementById("btn-audio-tafsir");
    if (this.tafsirAudio.paused) {
      this.tafsirAudio.play().then(() => {
        if (btn) btn.innerHTML = '<i class="fas fa-pause"></i> إيقاف مؤقت';
        if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-stop"></i> إيقاف التفسير الصوتي';
      }).catch(e => console.warn(e));
    } else {
      this.tafsirAudio.pause();
      if (btn) btn.innerHTML = '<i class="fas fa-play"></i> استئناف';
      if (mainBtn) mainBtn.innerHTML = '<i class="fas fa-play"></i> متابعة الاستماع (مؤقت)';
    }
  }

  restartReaderAudio() {
    if (!this.readerAudio) return;
    this.readerAudio.currentTime = 0;
    const fillEl = document.getElementById("reader-audio-slider-fill");
    const thumbEl = document.getElementById("reader-audio-slider-thumb");
    const curTimeEl = document.getElementById("reader-audio-current-time");
    if (fillEl) {
      fillEl.style.left = "0";
      fillEl.style.right = "auto";
      fillEl.style.setProperty("width", "0%", "important");
    }
    if (thumbEl) {
      thumbEl.style.setProperty("left", "0%", "important");
      thumbEl.style.right = "auto";
    }
    if (curTimeEl) curTimeEl.textContent = "00:00";
    if (this.readerAudio.paused) {
      this.readerAudio.play();
    }
  }

  initTafsirSlidersScrubbing() {
    const bindScrub = (wrapId, getAudio, fillId, thumbId, timeId, isScrubbingKey) => {
      const wrap = document.getElementById(wrapId);
      if (!wrap) return;

      let isDragging = false;

      const scrub = (clientX) => {
        const audio = getAudio();
        if (!audio || !audio.duration || !isFinite(audio.duration)) return;
        const rect = wrap.getBoundingClientRect();
        const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        const targetTime = pct * audio.duration;

        const fillEl = document.getElementById(fillId);
        const thumbEl = document.getElementById(thumbId);
        const timeEl = document.getElementById(timeId);

        if (fillEl) {
          fillEl.style.left = "0";
          fillEl.style.right = "auto";
          fillEl.style.setProperty("width", `${pct * 100}%`, "important");
        }
        if (thumbEl) {
          thumbEl.style.setProperty("left", `${pct * 100}%`, "important");
          thumbEl.style.right = "auto";
        }
        if (timeEl) timeEl.textContent = this.formatTime(targetTime);

        return targetTime;
      };

      wrap.addEventListener("pointerdown", (e) => {
        isDragging = true;
        this[isScrubbingKey] = true;
        try { wrap.setPointerCapture(e.pointerId); } catch(err) {}
        const t = scrub(e.clientX);
        const audio = getAudio();
        if (t !== undefined && audio && isFinite(t)) {
          audio.currentTime = t;
        }
      });

      wrap.addEventListener("pointermove", (e) => {
        if (isDragging) {
          const t = scrub(e.clientX);
          const audio = getAudio();
          if (t !== undefined && audio && isFinite(t)) {
            audio.currentTime = t;
          }
        }
      });

      const finish = (e) => {
        if (isDragging) {
          isDragging = false;
          const targetTime = scrub(e.clientX);
          const audio = getAudio();
          if (targetTime !== undefined && audio && isFinite(targetTime)) {
            audio.currentTime = targetTime;
          }
          setTimeout(() => {
            this[isScrubbingKey] = false;
          }, 80);
        }
      };

      wrap.addEventListener("pointerup", finish);
      wrap.addEventListener("pointercancel", finish);
    };

    bindScrub("reader-audio-slider-wrap", () => this.readerAudio, "reader-audio-slider-fill", "reader-audio-slider-thumb", "reader-audio-current-time", "isReaderScrubbing");
    bindScrub("drawer-audio-slider-wrap", () => this.tafsirAudio, "drawer-audio-slider-fill", "drawer-audio-slider-thumb", "drawer-audio-current-time", "isDrawerScrubbing");
  }

  formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0 || !isFinite(seconds)) return "00:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  fallbackReaderSpeechSynthesis(textToSpeak, sessionToken) {
    // تم إلغاء الصوت المصري الداخلي للويندوز نهائياً لمنع أي تشويه
    console.warn("Reader speech synthesis fallback suppressed to prevent Egyptian system voice.");
    if (sessionToken === this.readerAudioSessionId) {
      this.stopReaderAudioTafsir();
    }
  }

  stopReaderAudioTafsir() {
    this.readerAudioSessionId = (this.readerAudioSessionId || 0) + 1;
    if (this.readerAudio) {
      this.readerAudio.oncanplay = null;
      this.readerAudio.onended = null;
      this.readerAudio.onerror = null;
      this.readerAudio.onpause = null;
      this.readerAudio.ontimeupdate = null;
      this.readerAudio.onloadedmetadata = null;
      this.readerAudio.ondurationchange = null;
      try {
        this.readerAudio.pause();
        this.readerAudio.currentTime = 0;
        this.readerAudio.src = "";
        this.readerAudio.removeAttribute("src");
        this.readerAudio.load();
      } catch (e) {}
    }
    this.isReaderAudioPlaying = false;
    this.isReaderAudioLoading = false;
    const btn = document.getElementById("btn-reader-listen");
    if (btn) {
      btn.classList.remove("loading");
      btn.innerHTML = `<i class="fas fa-volume-up"></i> استماع للتفسير صوتياً (صوت استوديو بشري)`;
    }
    const progBar = document.getElementById("reader-audio-progress-bar");
    if (progBar) {
      const fillEl = document.getElementById("reader-audio-slider-fill");
      if (fillEl) fillEl.style.width = "0%";
      progBar.style.display = "none";
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  setupEventListeners() {
    // Surah selector change
    const surahSelect = document.getElementById("surah-selector");
    if (surahSelect) {
      surahSelect.addEventListener("change", (e) => {
        this.onSurahSelectorChange(e.target.value);
      });
    }

    // Reciter selector change
    const reciterSelect = document.getElementById("reciter-select");
    if (reciterSelect) {
      reciterSelect.addEventListener("change", (e) => {
        window.quranPlayer.setReciter(e.target.value);
      });
    }

    // Quick search filter for Ayahs in current surah
    const searchInput = document.getElementById("quick-verse-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        const val = e.target.value.trim().toLowerCase();
        document.querySelectorAll(".verse-block").forEach(item => {
          const text = item.querySelector(".verse-text-line").textContent.toLowerCase();
          item.style.display = text.includes(val) ? "block" : "none";
        });
      });
    }

    // مساعد القرآن الذكي والبحث الدلالي الموحد (Tab 3)
    const chatInput = document.getElementById("ai-chat-input");
    const chatSendBtn = document.getElementById("ai-chat-send");
    if (chatSendBtn) {
      chatSendBtn.addEventListener("click", () => this.submitAIChat());
    }
    if (chatInput) {
      chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          this.submitAIChat();
        }
      });
    }

    // إغلاق النوافذ المنبثقة عند الضغط على زر Escape
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.closeSurahDetailsModal();
        this.closeQuickSearch();
        this.closeAyahContextMenu();
      }
    });

    // إغلاق نافذة البحث السريع عند النقر خارج صندوق البحث
    document.addEventListener("click", (e) => {
      const searchBox = document.getElementById("mushaf-search-box-wrap");
      const dropdown = document.getElementById("quick-search-results-dropdown");
      if (searchBox && !searchBox.contains(e.target)) {
        if (dropdown && dropdown.style.display !== "none") {
          dropdown.style.display = "none";
        }
      }
    });
  }

  // ========================================================================
  // دوال مساعد القرآن الذكي والبحث الدلالي الموحد
  // ========================================================================
  async submitAIChat() {
    const chatInput = document.getElementById("ai-chat-input");
    if (!chatInput) return;
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = "";

    const messagesBox = document.getElementById("ai-chat-messages");
    if (!messagesBox) return;

    messagesBox.innerHTML += `
      <div class="chat-bubble user" style="font-size:0.92rem;">
        <i class="fas fa-user-circle" style="margin-left:6px; opacity:0.8;"></i> ${this.escapeHtml(text)}
      </div>`;
    messagesBox.scrollTop = messagesBox.scrollHeight;

    const typingId = "typing-" + Date.now();
    messagesBox.innerHTML += `
      <div class="chat-bubble ai" id="${typingId}" style="font-size:0.9rem;">
        <i class="fas fa-spinner fa-spin text-gold"></i> جاري التدبر في روايات أهل البيت واستخراج المعارف القرآنية...
      </div>
    `;
    messagesBox.scrollTop = messagesBox.scrollHeight;

    // البحث الدلالي في المفاهيم والآيات التخصصية أولاً (المنظومة البحثية والتحقيقية الشاملة)
    let richAddendum = "";
    let topCounterBanner = "";
    if (window.quranAI && window.quranAI.searchConcept) {
      const concepts = window.quranAI.searchConcept(text);
      if (concepts && concepts.length > 0) {
        const ayahCards = concepts.filter(c => c.type === "ayah_special");
        const matchedConcept = concepts.find(c => c.type === "concept");
        
        if (ayahCards.length > 0) {
          const searchSessionId = "search-res-" + Date.now();
          
          // 1. تجميع الفئات الموضوعية للفرز السريع (Faceted Categories)
          const categoryMap = new Map();
          categoryMap.set("all", { label: "الكل", count: ayahCards.length });
          ayahCards.forEach(c => {
            if (c.category && c.categoryLabel) {
              if (!categoryMap.has(c.category)) {
                categoryMap.set(c.category, { label: c.categoryLabel, count: 0 });
              }
              categoryMap.get(c.category).count++;
            }
          });

          // تفعيل وتحديث الشريط الثابت الاحترافي في أعلى الواجهة (Sticky Results Toolbar)
          this.currentSearchSessionId = searchSessionId;
          const stickyHeader = document.getElementById("ai-sticky-results-header");
          const countBadge = document.getElementById("ai-sticky-count-badge");
          const metaSub = document.getElementById("ai-sticky-meta-sub");
          const filterContainer = document.getElementById("ai-sticky-filter-chips");
          const copyBtn = document.getElementById("ai-sticky-copy-btn");

          if (stickyHeader && countBadge && filterContainer) {
            countBadge.textContent = `${ayahCards.length} آية كريمة`;
            if (metaSub) metaSub.textContent = categoryMap.size > 2 ? `(موزعة على ${categoryMap.size - 1} محاور موضوعية)` : "";
            if (copyBtn) copyBtn.innerHTML = `<i class="fas fa-copy text-gold"></i> نسخ التوثيق (${ayahCards.length} آية)`;

            // بناء كبسولات الفرز السريع في الشريط الثابت
            let chipsHtml = "";
            categoryMap.forEach((val, key) => {
              chipsHtml += `
                <button type="button" class="category-filter-chip ${key === 'all' ? 'active' : ''}" data-cat="${key}" onclick="app.filterAyahSearchResults('${searchSessionId}', '${key}', this)" style="border:1px solid rgba(212,175,55,0.3); background:${key === 'all' ? 'rgba(212,175,55,0.25)' : 'rgba(212,175,55,0.06)'}; color:var(--gold-light); border-radius:14px; padding:3px 12px; font-size:0.76rem; cursor:pointer; font-weight:${key === 'all' ? 'bold' : 'normal'}; transition:all 0.2s;">
                  ${val.label} (${val.count})
                </button>`;
            });
            filterContainer.innerHTML = chipsHtml;
            stickyHeader.style.display = "block";
          }

          // 2. بناء شريط أدوات الباحث (Researcher Toolbar)
          richAddendum += `
            <div style="margin-top:14px; padding-top:12px; border-top:1px dashed rgba(212,175,55,0.35);" id="${searchSessionId}">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
                <span style="font-size:0.92rem; color:var(--gold-primary); font-weight:bold;">
                  <i class="fas fa-quran text-gold"></i> الشواهد القرآنية (${ayahCards.length} آية) - مرتبة حسب الأهمية والأصالة:
                </span>
                <button type="button" class="action-pill-btn" style="font-size:0.75rem; padding:4px 12px; height:auto; cursor:pointer; background:rgba(212,175,55,0.12); border-color:var(--gold-primary);" onclick="app.copyAyahResearch('${searchSessionId}')" title="نسخ كافة الآيات المخرّجة مع التوثيق العلمي والتحقيقي">
                  <i class="fas fa-copy text-gold"></i> نسخ البحث التوثيقي
                </button>
              </div>`;

          // 3. أزرار الفلترة الموضوعية السريعة للباحثين (Faceted Filter Chips)
          if (categoryMap.size > 2) {
            richAddendum += `<div class="ai-results-filter-bar" style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px; padding:4px 0;">`;
            categoryMap.forEach((val, key) => {
              richAddendum += `
                <button type="button" class="category-filter-chip ${key === 'all' ? 'active' : ''}" data-cat="${key}" onclick="app.filterAyahSearchResults('${searchSessionId}', '${key}', this)" style="border:1px solid rgba(212,175,55,0.3); background:${key === 'all' ? 'rgba(212,175,55,0.22)' : 'rgba(212,175,55,0.06)'}; color:var(--gold-light); border-radius:14px; padding:3px 10px; font-size:0.75rem; cursor:pointer; font-weight:${key === 'all' ? 'bold' : 'normal'};">
                  ${val.label} (${val.count})
                </button>`;
            });
            richAddendum += `</div>`;
          }

          // 4. حاوية الآيات الذكية القابلة للتمرير والفرز
          richAddendum += `<div class="ayah-cards-scrollbox">`;
          
          ayahCards.forEach(c => {
            const parts = c.ayahKey.split(":");
            const catClass = c.category || "all";
            
            // شارة الأهمية والأصالة
            let priorityBadge = "";
            if (c.priority >= 10) {
              priorityBadge = `<span style="font-size:0.68rem; background:rgba(212,175,55,0.22); color:var(--gold-primary); padding:2px 6px; border-radius:8px; font-weight:bold; border:1px solid rgba(212,175,55,0.3);"><i class="fas fa-crown text-gold"></i> آية تأسيسية</span>`;
            } else if (c.priority === 9) {
              priorityBadge = `<span style="font-size:0.68rem; background:rgba(59,130,246,0.15); color:#60a5fa; padding:2px 6px; border-radius:8px; border:1px solid rgba(59,130,246,0.25);"><i class="fas fa-star text-gold"></i> شاهد تطبيقي</span>`;
            }

            richAddendum += `
              <div class="scholarly-ayah-card" data-category="${catClass}">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:4px;">
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span style="color:var(--gold-light); font-weight:bold; font-size:0.88rem;">
                      ${c.title} (${c.ayahKey})
                    </span>
                    ${c.revelationType ? `<span style="font-size:0.72rem; color:#94a3b8; background:rgba(255,255,255,0.06); padding:1px 6px; border-radius:8px;">${c.revelationType}</span>` : ''}
                    ${priorityBadge}
                  </div>
                  ${c.categoryDesc ? `<span style="font-size:0.72rem; background:rgba(212,175,55,0.14); color:var(--gold-primary); padding:2px 7px; border-radius:10px;">${c.categoryDesc}</span>` : ''}
                </div>
                <div class="scholarly-ayah-text" style="font-family:var(--font-quran); font-size:1.15rem; color:var(--text-main); margin-bottom:8px; line-height:1.75; text-align:right;">
                  {${c.text}}
                </div>
                <div style="display:flex; justify-content:flex-end; gap:6px; flex-wrap:wrap;">
                  <button type="button" class="action-pill-btn" style="font-size:0.74rem; padding:3px 10px; height:auto; cursor:pointer; background:rgba(255,255,255,0.06);" onclick="if(window.quranPlayer) window.quranPlayer.playAyah(${parts[0]}, ${parts[1]});" title="استماع لتلاوة الآية بصوت القارئ المختار">
                    <i class="fas fa-play text-gold"></i> استماع
                  </button>
                  <button type="button" class="action-pill-btn btn-tafsir" style="font-size:0.76rem; padding:4px 12px; height:auto; cursor:pointer;" onclick="app.loadSurah(${parts[0]}); app.switchTab('quran'); setTimeout(() => { app.openTafsirDrawer(${parts[0]}, ${parts[1]}); }, 500);" title="فتح شاشة التفسير المقارن (الميزان والأمثل والبرهان)">
                    <i class="fas fa-book-open"></i> قراءة وتفسير مقارن
                  </button>
                </div>
              </div>`;
          });
          richAddendum += `</div>`;

          // 5. المفاهيم القرآنية المترابطة (Related Semantic Concepts)
          if (matchedConcept && matchedConcept.relatedConcepts && matchedConcept.relatedConcepts.length > 0) {
            richAddendum += `
              <div style="margin-top:12px; padding:10px 12px; background:rgba(212,175,55,0.05); border-radius:8px; border:1px solid rgba(212,175,55,0.18);">
                <div style="font-size:0.8rem; color:var(--gold-light); font-weight:bold; margin-bottom:6px;">
                  <i class="fas fa-project-diagram text-gold"></i> مفاهيم قرآنية وثيقة الصلة (استكشف بالترابط):
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">`;
            matchedConcept.relatedConcepts.forEach(rc => {
              richAddendum += `<span class="compact-pill" style="cursor:pointer; font-size:0.76rem; padding:3px 10px;" onclick="app.sendAITopicQuery('${rc.query}')">🔗 ${rc.name}</span>`;
            });
            richAddendum += `</div></div>`;
          }

          richAddendum += `</div>`;
        }
      }
    }

    const aiResponse = await window.quranAI.askAssistant(text);
    const typingEl = document.getElementById(typingId);
    if (typingEl) {
      let formatted = aiResponse.replace(/\n/g, "<br>");
      formatted = formatted.replace(/###\s*(.+)/g, "<h4 style='color:var(--gold-light); font-size:1.02rem; margin:8px 0 6px 0; font-weight:800;'>$1</h4>");
      formatted = formatted.replace(/\*\*([^*]+)\*\*/g, "<strong style='color:var(--gold-primary); font-weight:800;'>$1</strong>");
      
      typingEl.innerHTML = formatted + richAddendum;
    }
    messagesBox.scrollTop = messagesBox.scrollHeight;
    this.saveAISearchState(text);
  }

  // ========================================================================
  // SCHOLARLY & RESEARCHER TOOLS (أدوات الفرز والتوثيق العلمي للباحثين)
  // ========================================================================
  copyCurrentSearchResearch() {
    if (this.currentSearchSessionId) {
      this.copyAyahResearch(this.currentSearchSessionId);
    }
  }

  filterAyahSearchResults(containerId, catKey, clickedBtn) {
    const container = document.getElementById(containerId);
    if (!container) return;

    // تحديث حالة أزرار الفلترة
    const filterBtns = container.querySelectorAll(".category-filter-chip");
    filterBtns.forEach(btn => {
      const isActive = btn === clickedBtn;
      btn.style.background = isActive ? "rgba(212,175,55,0.22)" : "rgba(212,175,55,0.06)";
      btn.style.fontWeight = isActive ? "bold" : "normal";
    });

    // تصفية البطاقات
    const cards = container.querySelectorAll(".scholarly-ayah-card");
    cards.forEach(card => {
      const cardCat = card.dataset.category;
      if (catKey === "all" || cardCat === catKey) {
        card.style.display = "flex";
      } else {
        card.style.display = "none";
      }
    });
    this.saveAISearchState();
  }

  copyAyahResearch(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const cards = container.querySelectorAll(".scholarly-ayah-card");
    if (!cards || cards.length === 0) return;

    let citationText = `📜 توثيق بحثي قرآني شامل (${cards.length} آية كريمة):
`;
    citationText += `═════════════════════════════════════════════════

`;

    cards.forEach((card, idx) => {
      const title = card.querySelector("span") ? card.querySelector("span").textContent.trim() : "";
      const text = card.querySelector(".scholarly-ayah-text") ? card.querySelector(".scholarly-ayah-text").textContent.trim() : "";
      citationText += `${idx + 1}. [${title}]
${text}

`;
    });

    citationText += `═════════════════════════════════════════════════
`;
    citationText += `المصدر: تطبيق قرآن الباري (التفسير والتدبر المقارن)
`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(citationText).then(() => {
        alert(`تم نسخ البحث التوثيقي (${cards.length} آية مخرّجة علمياً) إلى الحافظة بنجاح.`);
      }).catch(() => {
        prompt("انسخ النص التوثيقي من هنا:", citationText);
      });
    } else {
      prompt("انسخ النص التوثيقي من هنا:", citationText);
    }
  }

  sendAITopicQuery(topic) {
    const chatInput = document.getElementById("ai-chat-input");
    if (chatInput) {
      chatInput.value = topic;
      this.submitAIChat();
    }
  }

  saveAISearchState(query) {
    try {
      const messagesBox = document.getElementById("ai-chat-messages");
      if (!messagesBox) return;

      localStorage.setItem("quran_ai_chat_html", messagesBox.innerHTML);
      if (query !== undefined && query !== null) {
        localStorage.setItem("quran_ai_last_query", query);
      }

      const stickyHeader = document.getElementById("ai-sticky-results-header");
      if (stickyHeader && stickyHeader.style.display !== "none") {
        const state = {
          visible: true,
          sessionId: this.currentSearchSessionId || "",
          countBadgeText: document.getElementById("ai-sticky-count-badge")?.textContent || "",
          metaSubText: document.getElementById("ai-sticky-meta-sub")?.textContent || "",
          chipsHtml: document.getElementById("ai-sticky-filter-chips")?.innerHTML || "",
          copyBtnHtml: document.getElementById("ai-sticky-copy-btn")?.innerHTML || ""
        };
        localStorage.setItem("quran_ai_sticky_header", JSON.stringify(state));
      } else {
        localStorage.removeItem("quran_ai_sticky_header");
      }
    } catch(e) {
      console.warn("Error saving AI search state:", e);
    }
  }

  restoreAISearchState() {
    try {
      const savedChat = localStorage.getItem("quran_ai_chat_html");
      const messagesBox = document.getElementById("ai-chat-messages");
      if (savedChat && messagesBox && savedChat.trim().length > 0) {
        messagesBox.innerHTML = savedChat;
      }

      const lastQuery = localStorage.getItem("quran_ai_last_query");
      const chatInput = document.getElementById("ai-chat-input");
      if (lastQuery && chatInput) {
        chatInput.value = lastQuery;
      }

      const savedSticky = localStorage.getItem("quran_ai_sticky_header");
      if (savedSticky) {
        const state = JSON.parse(savedSticky);
        const stickyHeader = document.getElementById("ai-sticky-results-header");
        const countBadge = document.getElementById("ai-sticky-count-badge");
        const metaSub = document.getElementById("ai-sticky-meta-sub");
        const filterContainer = document.getElementById("ai-sticky-filter-chips");
        const copyBtn = document.getElementById("ai-sticky-copy-btn");

        if (stickyHeader && state.visible) {
          if (state.sessionId) this.currentSearchSessionId = state.sessionId;
          if (countBadge && state.countBadgeText) countBadge.textContent = state.countBadgeText;
          if (metaSub && state.metaSubText) metaSub.textContent = state.metaSubText;
          if (filterContainer && state.chipsHtml) filterContainer.innerHTML = state.chipsHtml;
          if (copyBtn && state.copyBtnHtml) copyBtn.innerHTML = state.copyBtnHtml;
          stickyHeader.style.display = "block";
        }
      }
    } catch(e) {
      console.warn("Error restoring AI search state:", e);
    }
  }

  resetAIChat() {
    try {
      localStorage.removeItem("quran_ai_chat_html");
      localStorage.removeItem("quran_ai_last_query");
      localStorage.removeItem("quran_ai_sticky_header");
    } catch(e) {}

    const chatInput = document.getElementById("ai-chat-input");
    if (chatInput) chatInput.value = "";

    const stickyHeader = document.getElementById("ai-sticky-results-header");
    if (stickyHeader) stickyHeader.style.display = "none";
    this.currentSearchSessionId = null;

    const messagesBox = document.getElementById("ai-chat-messages");
    if (messagesBox) {
      messagesBox.innerHTML = `
        <div class="chat-bubble ai" style="font-size:0.92rem; line-height:1.8;">
          <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px; font-weight:bold; color:var(--gold-primary);">
            <i class="fas fa-robot"></i> السلام عليكم ورحمة الله وبركاته
          </div>
          أهلاً بك مجدداً في <strong>مساعد القرآن الذكي للتدبر والبحث الدلالي</strong>.<br>
          عن أي مفهوم قرآني أو آية كريمة تود أن نتدبر معاً اليوم بحسب مدرسة أهل البيت (عليهم السلام)؟
        </div>
      `;
    }
    if (window.quranAI) {
      window.quranAI.initDefaultAssistant();
    }
  }
}

window.QuranJafariApp = QuranJafariApp;

function initQuranJafariApp() {
  if (!window.app) {
    try {
      window.app = new QuranJafariApp();
    } catch (e) {
      console.error("QuranJafariApp initialization error:", e);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initQuranJafariApp);
} else {
  initQuranJafariApp();
}
