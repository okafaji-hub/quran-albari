/**
 * ==========================================================================
 * مشغل التلاوة الصوتية المتزامنة - القرآن الجعفري
 * يدعم كبار قراء المذهب الجعفري المعتمدين ومكرر الآيات التفاعلي للحفظ
 * ==========================================================================
 */

class QuranAudioPlayer {
  constructor() {
    this.audio = new Audio();
    this.currentSurah = 1;
    this.currentAyah = 1;
    this.totalAyahs = 7;
    this.isPlaying = false;
    this.playbackRate = 1.0;

    // Custom Ayah Repeat Engine (تحكم كامل للمستخدم بعدد مرات إعادة الآية)
    this.repeatCount = 1; // 1 = play once (no repeat)
    this.currentRepeatIndex = 1;
    this.autoScroll = true;
    this.continuousPlay = true; // نعم (متابعة القراءة) أو لا (قراءة الآية المحددة فقط)
    this.pendingPlayTarget = null;
    this.promptOnEndAfterPlay = null;

    // Reciters list (verified authentic Shia reciters + master murattals)
    this.reciters = {
      "parhizgar": {
        name: "القارئ شهريار برهيزكار (شيعي - تحفيظ آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Parhizgar_48kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "karim_mansoori": {
        name: "القارئ كريم منصوري (شيعي - تجويد آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Karim_Mansoori_40kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "minshawy": {
        name: "الشيخ محمد صديق المنشاوي (مرتل آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Minshawy_Murattal_128kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "abdulbasit": {
        name: "الشيخ عبد الباسط عبد الصمد (مرتل آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "alafasy": {
        name: "مشاري راشد العفاسي (آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Alafasy_128kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "husary": {
        name: "الشيخ محمود خليل الحصري (المعلم آية بآية)",
        type: "ayah",
        urlPattern: (s, a) => `https://everyayah.com/data/Husary_128kbps/${this.pad(s, 3)}${this.pad(a, 3)}.mp3`
      },
      "maytham_tammar": {
        name: "الحاج ميثم التمار (تلاوة عراقية خاشعة - السورة كاملة)",
        type: "surah",
        urlPattern: (s, a) => `https://archive.org/download/MoshafHajMaythamAlTammar/${this.pad(s, 3)}.mp3`
      },
      "amer_kazemi": {
        name: "الشيخ عامر الكاظمي (العتبة الكاظمية - السورة كاملة)",
        type: "surah",
        urlPattern: (s, a) => `https://archive.org/download/Amer-AlKazemy/${this.pad(s, 3)}.mp3`
      }
    };

    // Default reciter is authentic Shia Qari Parhizgar for flawless verse-by-verse repetition
    this.currentReciter = "parhizgar";
    this.isDraggingProgress = false;

    this.initAudioEvents();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => this.initScrubbing());
    } else {
      this.initScrubbing();
    }
  }

  pad(num, size) {
    let s = num + "";
    while (s.length < size) s = "0" + s;
    return s;
  }

  initAudioEvents() {
    this.audio.addEventListener("ended", () => {
      const reciter = this.reciters[this.currentReciter];
      if (reciter && reciter.type === "ayah") {
        // Handle User-Selected Repeat Count
        if (this.currentRepeatIndex < this.repeatCount) {
          this.currentRepeatIndex++;
          this.replayCurrentAyah();
        } else {
          this.currentRepeatIndex = 1;

          // If this ayah was explicitly selected to ask for continuation after ending:
          if (this.promptOnEndAfterPlay && 
              this.promptOnEndAfterPlay.surah === this.currentSurah && 
              this.promptOnEndAfterPlay.ayah === this.currentAyah) {
            const target = this.promptOnEndAfterPlay;
            this.promptOnEndAfterPlay = null;
            this.updatePlayState(false);
            this.showContinuationPrompt(target.surah, target.ayah);
            return;
          }

          if (this.continuousPlay) {
            this.nextAyah();
          } else {
            this.updatePlayState(false);
          }
        }
      } else {
        // Surah completed
        this.updatePlayState(false);
      }
    });

    this.audio.addEventListener("play", () => {
      this.updatePlayState(true);
    });

    this.audio.addEventListener("pause", () => {
      this.updatePlayState(false);
    });

    this.audio.addEventListener("error", (e) => {
      console.warn("Audio stream error:", e);
      this.updatePlayState(false);
    });

    this.audio.addEventListener("timeupdate", () => {
      this.updateProgressUI();
    });

    this.audio.addEventListener("loadedmetadata", () => {
      this.updateProgressUI();
    });

    this.audio.addEventListener("durationchange", () => {
      this.updateProgressUI();
    });
  }

  updateProgressUI() {
    if (this.isDraggingProgress) return;
    const curTimeEl = document.getElementById("dock-audio-current-time");
    const totTimeEl = document.getElementById("dock-audio-total-time");
    const fillEl = document.getElementById("dock-progress-fill");
    const thumbEl = document.getElementById("dock-progress-thumb");

    const cur = this.audio.currentTime || 0;
    const dur = this.audio.duration;

    if (curTimeEl) curTimeEl.textContent = this.formatTime(cur);

    if (dur && isFinite(dur) && dur > 0) {
      if (totTimeEl) totTimeEl.textContent = this.formatTime(dur);
      const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (thumbEl) thumbEl.style.left = `${pct}%`;
    } else {
      if (totTimeEl) totTimeEl.textContent = "--:--";
      if (fillEl) fillEl.style.width = "0%";
      if (thumbEl) thumbEl.style.left = "0%";
    }
  }

  formatTime(seconds) {
    if (isNaN(seconds) || seconds < 0 || !isFinite(seconds)) return "00:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  seek(event) {
    if (!this.audio || !this.audio.duration || !isFinite(this.audio.duration)) return;
    const wrap = document.getElementById("dock-progress-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    this.audio.currentTime = pct * this.audio.duration;
    this.updateProgressUI();
  }

  skip(seconds) {
    if (!this.audio || !this.audio.duration || !isFinite(this.audio.duration)) return;
    const newTime = Math.max(0, Math.min(this.audio.duration, (this.audio.currentTime || 0) + seconds));
    this.audio.currentTime = newTime;
    this.updateProgressUI();
  }

  initScrubbing() {
    const wrap = document.getElementById("dock-progress-wrap");
    if (!wrap) return;

    const handleScrub = (clientX) => {
      if (!this.audio || !this.audio.duration || !isFinite(this.audio.duration)) return;
      const rect = wrap.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = pct * this.audio.duration;

      const fillEl = document.getElementById("dock-progress-fill");
      const thumbEl = document.getElementById("dock-progress-thumb");
      const curTimeEl = document.getElementById("dock-audio-current-time");

      if (fillEl) fillEl.style.width = `${pct * 100}%`;
      if (thumbEl) thumbEl.style.left = `${pct * 100}%`;
      if (curTimeEl) curTimeEl.textContent = this.formatTime(targetTime);

      return targetTime;
    };

    wrap.addEventListener("pointerdown", (e) => {
      this.isDraggingProgress = true;
      try { wrap.setPointerCapture(e.pointerId); } catch(err) {}
      handleScrub(e.clientX);
    });

    wrap.addEventListener("pointermove", (e) => {
      if (this.isDraggingProgress) {
        handleScrub(e.clientX);
      }
    });

    const finishDrag = (e) => {
      if (this.isDraggingProgress) {
        this.isDraggingProgress = false;
        const targetTime = handleScrub(e.clientX);
        if (targetTime !== undefined && this.audio) {
          this.audio.currentTime = targetTime;
        }
      }
    };

    wrap.addEventListener("pointerup", finishDrag);
    wrap.addEventListener("pointercancel", finishDrag);
  }

  // Play selected Ayah immediately, then ask if user wants to continue when it ends
  playAyahWithPromptOnEnd(surah, ayah) {
    this.promptOnEndAfterPlay = { surah: parseInt(surah), ayah: parseInt(ayah) };
    this.playAyah(surah, ayah);
  }

  // Confirmation Pop-up: تظهر بعد الانتهاء من قراءة الآية المحددة
  showContinuationPrompt(surah, ayah) {
    const overlay = document.getElementById("play-confirm-overlay");
    const textEl = document.getElementById("play-confirm-text");
    const surahObj = window.SURAHS_DATA ? window.SURAHS_DATA.find(s => s.number === parseInt(surah)) : null;
    const cleanName = surahObj ? surahObj.name.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "").trim() : surah;
    if (textEl) {
      textEl.innerHTML = `تم الانتهاء من تلاوة الآية (${ayah}) من سورة ${cleanName}.<br><span style="color:var(--gold-light); font-weight:bold; display:block; margin-top:6px;">هل تريد أن يكمل القارئ تلاوة الآيات التالية؟</span>`;
    }
    if (overlay) overlay.classList.add("active");
  }

  confirmPlayWithContinuation(continueNext) {
    this.closePlaybackConfirm();
    if (continueNext) {
      this.continuousPlay = true;
      if (window.app && window.app.showToast) {
        window.app.showToast("▶ جارِ إكمال التلاوة ومتابعة الآيات التالية...");
      }
      this.nextAyah();
    } else {
      this.continuousPlay = false;
      this.updatePlayState(false);
      if (window.app && window.app.showToast) {
        window.app.showToast("⏹ تم إيقاف التلاوة بعد الآية المحددة");
      }
    }
  }

  closePlaybackConfirm() {
    const overlay = document.getElementById("play-confirm-overlay");
    if (overlay) overlay.classList.remove("active");
  }

  setRepeatCount(count) {
    this.repeatCount = parseInt(count) || 1;
    this.currentRepeatIndex = 1;

    // If user enables repetition while on a full-surah reciter, auto-switch to verse-by-verse reciter
    const reciter = this.reciters[this.currentReciter];
    if (this.repeatCount > 1 && reciter && reciter.type === "surah") {
      this.currentReciter = "parhizgar";
      const reciterSelect = document.getElementById("reciter-select");
      if (reciterSelect) {
        reciterSelect.value = "parhizgar";
      }
      this.showToast(`🔁 تم تفعيل التكرار (${this.repeatCount} مرات): تم التحويل تلقائياً لقارئ التحفيظ (شهريار برهيزكار).`);
    } else if (this.repeatCount > 1) {
      this.showToast(`🔁 تم ضبط تكرار كل آية ${this.repeatCount > 900 ? 'بشكل مستمر' : this.repeatCount + ' مرات'}`);
    }

    this.updateDockUI();
    this.updateActiveVerseUI();
  }

  setReciter(reciterKey) {
    if (this.reciters[reciterKey]) {
      this.currentReciter = reciterKey;
      const reciter = this.reciters[reciterKey];
      
      if (this.repeatCount > 1 && reciter.type === "surah") {
        this.showToast("⚠️ ملاحظة: هذا القارئ يسجل السورة كاملة بملف واحد بدون تقسيم آيات.");
      }

      if (this.isPlaying) {
        this.playAyah(this.currentSurah, this.currentAyah);
      } else {
        this.updateDockUI();
      }
    }
  }

  setSpeed(rate) {
    this.playbackRate = parseFloat(rate);
    this.audio.playbackRate = this.playbackRate;
  }

  getBasmalahOffset() {
    // قاعدة فقهية وقرائية دقيقة:
    // في سورة الفاتحة (1): البسملة هي الآية رقم 1 فتُكرر دائماً.
    // في سورة التوبة (9): لا توجد بسملة أصلاً.
    // في باقي السور (2 إلى 114): تسجيل الآية 1 يبدأ بالاستعاذة والبسملة.
    // عند التكرار (repeat index > 1): يتم تخطي البسملة والاستعاذة والبدء من نص الآية فقط مباشرة.
    if (this.currentSurah === 1 || this.currentSurah === 9 || this.currentAyah !== 1) {
      return 0;
    }
    const offsets = {
      "parhizgar": 5.6,
      "karim_mansoori": 5.8,
      "minshawy": 6.2,
      "abdulbasit": 7.5,
      "alafasy": 5.4,
      "husary": 5.8
    };
    return offsets[this.currentReciter] || 5.6;
  }

  replayCurrentAyah() {
    this.updateActiveVerseUI();
    this.updateDockUI();

    // تخطي الاستعاذة والبسملة عند تكرار الآية الأولى (ما عدا سورة الفاتحة)
    const startOffset = this.getBasmalahOffset();
    this.audio.currentTime = startOffset;

    const playPromise = this.audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(err => {
        const reciter = this.reciters[this.currentReciter] || this.reciters["parhizgar"];
        this.audio.src = reciter.urlPattern(this.currentSurah, this.currentAyah);
        this.audio.currentTime = startOffset;
        this.audio.play();
      });
    }
  }

  playAyah(surahNum, ayahNum, isRepeatInstance = false) {
    this.currentSurah = parseInt(surahNum);
    this.currentAyah = parseInt(ayahNum);

    if (!isRepeatInstance) {
      this.currentRepeatIndex = 1;
    }

    const reciter = this.reciters[this.currentReciter] || this.reciters["parhizgar"];
    const audioUrl = reciter.urlPattern(this.currentSurah, this.currentAyah);

    // Fast replay if same URL
    if (isRepeatInstance && this.audio.src && this.audio.src.includes(this.pad(this.currentSurah, 3) + this.pad(this.currentAyah, 3))) {
      this.replayCurrentAyah();
      return;
    }

    this.audio.src = audioUrl;
    this.audio.playbackRate = this.playbackRate;
    
    // إذا كان تكراراً للآية الأولى، ابدأ بعد البسملة فوراً
    const startOffset = isRepeatInstance ? this.getBasmalahOffset() : 0;
    
    this.audio.play().then(() => {
      if (startOffset > 0) {
        this.audio.currentTime = startOffset;
      }
      this.updateActiveVerseUI();
      this.updateDockUI();
    }).catch(err => {
      console.log("Playback interaction notice:", err);
    });
  }

  togglePlayPause() {
    if (this.isPlaying) {
      this.audio.pause();
    } else {
      if (!this.audio.src) {
        this.playAyah(this.currentSurah, this.currentAyah || 1);
      } else {
        this.audio.play();
      }
    }
  }

  nextAyah() {
    if (this.currentAyah < this.totalAyahs) {
      this.currentRepeatIndex = 1;
      this.playAyah(this.currentSurah, this.currentAyah + 1);
    } else {
      this.updatePlayState(false);
      this.showToast("تمت تلاوة السورة المباركة بحمد الله.");
    }
  }

  prevAyah() {
    if (this.currentAyah > 1) {
      this.currentRepeatIndex = 1;
      this.playAyah(this.currentSurah, this.currentAyah - 1);
    }
  }

  showDock() {
    const dock = document.querySelector(".audio-dock");
    if (dock) dock.classList.add("active");
  }

  hideDock() {
    const dock = document.querySelector(".audio-dock");
    if (dock) dock.classList.remove("active");
  }

  closeDock() {
    if (this.isPlaying) {
      this.audio.pause();
    }
    this.hideDock();
  }

  updatePlayState(playing) {
    this.isPlaying = playing;
    const masterBtn = document.getElementById("master-play-btn");
    if (masterBtn) {
      masterBtn.innerHTML = playing ? '<i class="fas fa-pause"></i>' : '<i class="fas fa-play"></i>';
      masterBtn.title = playing ? "إيقاف مؤقت" : "تشغيل";
    }

    if (playing) {
      this.showDock();
    }
  }

  updateActiveVerseUI() {
    // Remove previous active classes
    document.querySelectorAll(".verse-block.active-playing, .quran-page-ayah.active-playing").forEach(el => {
      el.classList.remove("active-playing");
      const badge = el.querySelector(".verse-repeat-tag");
      if (badge) badge.remove();
    });

    // 1. If in Mushaf Page Mode: synchronize page and highlight page ayah
    if (window.app && window.app.mushafViewMode === "page") {
      if (window.QURAN_UTHMANI) {
        const s = window.QURAN_UTHMANI.find(item => item.number === this.currentSurah);
        if (s && s.ayahs) {
          const a = s.ayahs.find(item => item.numberInSurah === this.currentAyah);
          if (a && a.page && a.page !== window.app.currentPageNumber) {
            window.app.goToMushafPage(a.page, false);
          }
        }
      }

      const pageAyahEl = document.getElementById(`page-ayah-${this.currentSurah}-${this.currentAyah}`);
      if (pageAyahEl) {
        pageAyahEl.classList.add("active-playing");
        if (this.autoScroll) {
          pageAyahEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    }

    // 2. If in Verses List Mode: highlight verse card
    const activeEl = document.getElementById(`verse-${this.currentSurah}-${this.currentAyah}`);
    if (activeEl) {
      activeEl.classList.add("active-playing");
      
      // Add repeat counter tag on verse if repeat is active
      if (this.repeatCount > 1) {
        const textRow = activeEl.querySelector(".verse-text-line");
        if (textRow && !activeEl.querySelector(".verse-repeat-tag")) {
          const repeatTag = document.createElement("div");
          repeatTag.className = "verse-repeat-tag";
          const isSkippingBasmalah = (this.currentSurah !== 1 && this.currentAyah === 1 && this.currentRepeatIndex > 1);
          const skipNote = isSkippingBasmalah ? " (تكرار الآية فقط بدون بسملة)" : "";
          repeatTag.innerHTML = `<i class="fas fa-redo-alt fa-spin"></i> إعادة ${this.currentRepeatIndex} من ${this.repeatCount > 900 ? '∞' : this.repeatCount}${skipNote}`;
          textRow.parentNode.insertBefore(repeatTag, textRow.nextSibling);
        }
      }

      if (this.autoScroll && window.app && window.app.mushafViewMode !== "page") {
        activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
  }

  updateDockUI() {
    const surahLabel = document.getElementById("dock-surah-label");
    const ayahLabel = document.getElementById("dock-ayah-label");
    
    if (surahLabel && window.SURAHS_DATA) {
      const meta = window.SURAHS_DATA.find(s => s.number === this.currentSurah);
      if (meta) {
        const cleanName = meta.name.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "").trim();
        surahLabel.textContent = `سورة ${cleanName}`;
      }
    }
    if (ayahLabel) {
      const reciter = this.reciters[this.currentReciter];
      if (reciter && reciter.type === "surah") {
        ayahLabel.innerHTML = `<span>تلاوة السورة كاملة • ${reciter.name.split('(')[0]}</span>`;
      } else {
        const repText = this.repeatCount > 1 
          ? `<span class="dock-rep-indicator"><i class="fas fa-redo-alt"></i> ${this.currentRepeatIndex}/${this.repeatCount > 900 ? '∞' : this.repeatCount}</span>` 
          : "";
        ayahLabel.innerHTML = `<span>الآية ${this.currentAyah} من ${this.totalAyahs}</span> ${repText}`;
      }
    }
  }

  showToast(msg) {
    let toast = document.getElementById("quran-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "quran-toast";
      toast.className = "quran-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("show");
    setTimeout(() => {
      toast.classList.remove("show");
    }, 3500);
  }
}

window.quranPlayer = new QuranAudioPlayer();
