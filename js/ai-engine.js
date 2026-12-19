/**
 * ==========================================================================
 * ماكنة الذكاء الاصطناعي القرآنية الجعفرية (AI Quranic Engine)
 * 1. محرك البحث الدلالي بالمفاهيم والمشاعر (Semantic Concept Search)
 * 2. المساعد التفاعلي للتدبر الجعفري (Interactive Tadabbur Assistant)
 * ==========================================================================
 */

class QuranAIEngine {
  constructor() {
    this.db = window.JAFARI_DB || {};
    this.messages = [];
    this.initDefaultAssistant();
  }

  initDefaultAssistant() {
    this.messages = [
      {
        sender: "ai",
        text: `السلام عليكم ورحمة الله وبركاته.. أهلاً بك في **مساعد القرآن الذكي للتدبر**.
أنا هنا لمساعدتك في:
1. بيان أسباب النزول وفضائل الآيات وفق روايات أهل البيت (عليهم السلام).
2. استعراض لطائف الآيات وتفاسير الميزان للعلامة الطباطبائي، الأمثل للشيخ مكارم الشيرازي، والبرهان للسيد البحراني.
3. استخراج الدروس العملية للحياة والرد على أي تساؤل قرآني وعقائدي.

عن أي آية أو مفهوم قرآني تود أن نتدبر معاً اليوم؟`
      }
    ];
  }

  // مساعدة: تطبيع النصوص للبحث الذكي
  normalizeArabic(str) {
    if (!str) return "";
    return str
      .replace(/[\u0670\u0671]/g, "ا")
      .replace(/[\u064B-\u065F\u0610-\u061A\u06D6-\u06ED\u06DF]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/[ة]/g, "ه")
      .replace(/[ى]/g, "ي")
      .trim();
  }

  // 1. Semantic Concept Search (البحث الدلالي الذكي المدعوم بالقرآن والتفاسير)
  searchConcept(query) {
    if (!query || !query.trim()) return [];
    const cleanQuery = query.trim().toLowerCase();
    const normQ = this.normalizeArabic(cleanQuery);
    const queryTokens = normQ.split(/\s+/).map(w => {
      // إزالة واو العطف أو فاء العطف أو اللام والباء للتجذير السريع
      if (w.length > 3 && (w.startsWith("و") || w.startsWith("ف") || w.startsWith("ب") || w.startsWith("ل") || w.startsWith("ك"))) {
        return w.slice(1);
      }
      return w;
    }).filter(w => w.length > 1);

    const results = [];
    const addedKeys = new Set();
    const concepts = this.db.semantic_concepts || [];

    // أ. المطابقة مع المفاهيم المنسقة مسبقاً (Semantic Concepts)
    concepts.forEach(c => {
      const matchKeyword = c.keywords.some(k => {
        const normK = this.normalizeArabic(k);
        return normQ.includes(normK) || normK.includes(normQ) || queryTokens.some(t => normK.includes(t));
      });
      const normName = this.normalizeArabic(c.name);
      const matchName = normName.includes(normQ) || queryTokens.some(t => normName.includes(t));

      if (matchKeyword || matchName) {
        results.push({
          type: "concept",
          conceptId: c.concept_id,
          title: c.name,
          explanation: c.explanation,
          keyAyat: c.key_ayat,
          relatedConcepts: c.related_concepts || [],
          detailedAyat: c.parent_ayat_details || null
        });
      }
    });

    // ب. المطابقة مع الآيات الخاصة ذات التفاسير الشاملة (Special Ayahs)
    const specialAyahs = this.db.special_ayahs || {};
    Object.keys(specialAyahs).forEach(key => {
      const item = specialAyahs[key];
      const normText = this.normalizeArabic(item.text);
      const normTitle = this.normalizeArabic(item.title);
      const matchText = normText.includes(normQ) || (queryTokens.length > 0 && queryTokens.every(t => normText.includes(t)));
      const matchTitle = normTitle.includes(normQ) || (queryTokens.length > 0 && queryTokens.every(t => normTitle.includes(t)));
      const matchTags = (item.tags || []).some(t => {
        const normTag = this.normalizeArabic(t);
        return normTag.includes(normQ) || normQ.includes(normTag) || queryTokens.some(tok => normTag.includes(tok));
      });

      if (matchText || matchTitle || matchTags) {
        results.push({
          type: "ayah_special",
          ayahKey: key,
          surah: item.surah,
          ayah: item.ayah,
          title: item.title,
          text: item.text,
          mizan: item.tafsir_mizan,
          burhan: item.tafsir_burhan,
          amthal: item.tafsir_amthal
        });
        addedKeys.add(key);
      }
    });

    // ج. استخراج كافة الآيات المفتاحية المرتبطة بالمفاهيم المتطابقة دون أي حصر أو اقتطاع
    results.forEach(res => {
      if (res.type === "concept") {
        if (res.detailedAyat && Array.isArray(res.detailedAyat)) {
          res.detailedAyat.forEach(item => {
            if (!addedKeys.has(item.ayahKey)) {
              results.push({
                type: "ayah_special",
                ayahKey: item.ayahKey,
                surah: item.surah,
                ayah: item.ayah,
                title: item.title,
                priority: item.priority || 5,
                category: item.category || 'all',
                categoryLabel: item.categoryLabel || '',
                categoryDesc: item.categoryDesc,
                revelationType: item.revelationType || '',
                text: item.text
              });
              addedKeys.add(item.ayahKey);
            }
          });
        } else if (res.keyAyat) {
          res.keyAyat.forEach(k => {
            if (!addedKeys.has(k)) {
              const parts = k.split(":");
              const sNum = parseInt(parts[0]);
              const aNum = parseInt(parts[1]);
              let sName = `سورة ${sNum}`;
              let aText = "";

              if (window.QURAN_UTHMANI) {
                const surahObj = window.QURAN_UTHMANI.find(s => s.number === sNum);
                if (surahObj) {
                  sName = surahObj.name.replace(/سُورَةُ\s+/g, "").trim();
                  const aObj = surahObj.ayahs.find(a => a.numberInSurah === aNum);
                  if (aObj) aText = aObj.text;
                }
              }

              if (aText) {
                results.push({
                  type: "ayah_special",
                  ayahKey: k,
                  surah: sNum,
                  ayah: aNum,
                  title: `سورة ${sName} (الآية ${aNum})`,
                  text: aText
                });
                addedKeys.add(k);
              }
            }
          });
        }
      }
    });

    // د. بحث حي مباشر في نص المصحف الشريف (QURAN_UTHMANI) لضمان شمولية البحث القرآني
    if (window.QURAN_UTHMANI && queryTokens.length > 0 && results.filter(r => r.type === "ayah_special").length < 35) {
      for (const surah of window.QURAN_UTHMANI) {
        for (const ayah of surah.ayahs) {
          const aNorm = this.normalizeArabic(ayah.text);
          if (queryTokens.every(tok => aNorm.includes(tok))) {
            const k = `${surah.number}:${ayah.numberInSurah}`;
            if (!addedKeys.has(k)) {
              results.push({
                type: "ayah_special",
                ayahKey: k,
                surah: surah.number,
                ayah: ayah.numberInSurah,
                title: `سورة ${surah.name.replace(/سُورَةُ\s+/g, "").trim()} (الآية ${ayah.numberInSurah})`,
                text: ayah.text
              });
              addedKeys.add(k);
              if (results.filter(r => r.type === "ayah_special").length >= 40) break;
            }
          }
        }
        if (results.filter(r => r.type === "ayah_special").length >= 40) break;
      }
    }

    const conceptsPart = results.filter(r => r.type === "concept");
    const ayahsPart = results.filter(r => r.type === "ayah_special");
    // Sort ayahs by priority descending (Foundational 10 -> Exemplary 9 -> Analytical 8 -> Fiqh 6)
    ayahsPart.sort((a, b) => (b.priority || 5) - (a.priority || 5));
    return [...conceptsPart, ...ayahsPart];
  }

  // 2. Interactive AI Assistant Response Generator
  async askAssistant(userPrompt) {
    const cleanPrompt = (userPrompt || "").trim();
    const normPrompt = this.normalizeArabic(cleanPrompt);
    const special = this.db.special_ayahs || {};

    // 1. استفسارات آية التطهير وأهل البيت (ع)
    if (normPrompt.includes("تطهير") || normPrompt.includes("اهل البيت") || normPrompt.includes("عصمه") || cleanPrompt.includes("33:33")) {
      const a = special["33:33"];
      return `### 💎 آية التطهير المباركة (الأحزاب: 33)
**قوله تعالى:** {${a ? a.text : "إِنَّمَا يُرِيدُ اللَّهُ لِيُذْهِبَ عَنكُمُ الرِّجْسَ أَهْلَ الْبَيْتِ وَيُطَهِّرَكُمْ تَطْهِيرًا"}}

**خلاصة تفسير الميزان للعلامة الطباطبائي (قدس):**
${a ? a.tafsir_mizan : "دلالة حصر قطعية وإرادة تكوينية تدل على عصمة أصحاب الكساء الخمسة دون غيرهم."}

**روايات التفسير الروائي (البرهان في تفسير القرآن):**
${a ? a.tafsir_burhan : "نزلت في بيت أم سلمة في رسول الله وعلي وفاطمة والحسن والحسين (عليهم السلام)."}

**الدروس واللطائف المستفادة:**
تثبت هذه الآية الكريمة العصمة الإلهية الصريحة لأصحاب الكساء الخمسة (صلوات الله عليهم)، وتدل على أن التطهير من كل رجس وضلال هو عناية ربانية خاصة لضمان حفظ الدين وهداية البشرية.`;
    }

    // 2. استفسارات الولاية والتصدق بالخاتم
    if (normPrompt.includes("ولايه") || normPrompt.includes("خاتم") || normPrompt.includes("راكعون") || cleanPrompt.includes("5:55")) {
      const a = special["5:55"];
      return `### 🌟 آية الولاية العظمى (المائدة: 55)
**قوله تعالى:** {${a ? a.text : "إِنَّمَا وَلِيُّكُمُ اللَّهُ وَرَسُولُهُ وَالَّذِينَ آمَنُوا الَّذِينَ يُقِيمُونَ الصَّلَاةَ وَيُؤْتُونَ الزَّكَاةَ وَهُمْ رَاكِعُونَ"}}

**تفسير الميزان (العلامة الطباطبائي):**
${a ? a.tafsir_mizan : "إثبات الولاية العامة والإمامة بالنص الصريح فيمن تصدق بخاتمه وهو راكع."}

**بيان التفسير الأمثل (الشيخ مكارم الشيرازي):**
${a ? a.tafsir_amthal : "اتفاق المفسرين من الفريقين على نزولها في أمير المؤمنين علي بن أبي طالب (ع)."}

**روايات العترة الطاهرة (تفسير البرهان):**
${a ? a.tafsir_burhan : "روايات متواترة في قصة تصدق الإمام علي (ع) بالخاتم على السائل في المسجد."}`;
    }

    // 3. آية التبليغ ويوم الغدير الأغر
    if (normPrompt.includes("غدير") || normPrompt.includes("تبليغ") || cleanPrompt.includes("5:67")) {
      const a = special["5:67"];
      return `### 📜 آية التبليغ ويوم الغدير الأغر (المائدة: 67)
**قوله تعالى:** {${a ? a.text : "يَا أَيُّهَا الرَّسُولُ بَلِّغْ مَا أُنزِلَ إِلَيْكَ مِن رَّبِّكَ وَإِن لَّمْ تَفْعَلْ فَمَا بَلَّغْتَ رِسَالَتَهُ"}}

**تحليل الميزان:**
${a ? a.tafsir_mizan : "الأمر بتبليغ ولاية الإمام علي (ع) في غدير خم لضمان بقاء الدين."}

**رواية أهل البيت (تفسير البرهان):**
${a ? a.tafsir_burhan : "حديث الغدير المتواتر: من كنت مولاه فهذا علي مولاه."}

**الدرس العملي:**
الإمامة والقيادة المعصومة ليست مسألة ثانوية، بل هي قوام الرسالة وضمان عدم انحراف الأمة.`;
    }

    // 4. استفسارات الجنة والنار والمعاد الأخروي (استجابة مباشرة ومفصلة)
    if (normPrompt.includes("جنه") || normPrompt.includes("نار") || normPrompt.includes("معاد") || normPrompt.includes("قيامه") || normPrompt.includes("اخرة") || normPrompt.includes("حساب")) {
      return `### 🌺 تدبر في آيات الجنة والنار ومصير الدارين
القرآن الكريم يضع الجنة والنار كمرآة لحقيقة العمل الإنساني وعقيدة التوحيد في الدنيا:

1. **ميزان الفوز الحقيقي وعدم الاستواء:**
{لَا يَسْتَوِي أَصْحَابُ النَّارِ وَأَصْحَابُ الْجَنَّةِ ۚ أَصْحَابُ الْجَنَّةِ هُمُ الْفَائِزُونَ} (الحشر: 20).
* **في مدرسة أهل البيت (ع):** روى تفسير البرهان عن النبي (ص) أن أصحاب الجنة هم المتمسكون بولاية الله ورسوله وعترته الطاهرة، الذين جسدوا الإيمان عملاً وورعاً.

2. **قيمة الحياة الدنيا أمام النعيم الأبدي:**
{كُلُّ نَفْسٍ ذَائِقَةُ الْمَوْتِ ۗ وَإِنَّمَا تُوَفَّوْنَ أُجُورَكُمْ يَوْمَ الْقِيَامَةِ ۖ فَمَن زُحْزِحَ عَنِ النَّارِ وَأُدْخِلَ الْجَنَّةَ فَقَدْ فَازَ ۗ وَمَا الْحَيَاةُ الدُّنْيَا إِلَّا مَتَاعُ الْغُرُورِ} (آل عمران: 185).
* **بيان الميزان:** الجنة والنار هما تجسيم لحقائق الأعمال وبواطنها {إِنَّمَا تُجْزَوْنَ مَا كُنتُمْ تَعْمَلُونَ}.

3. **حوار أصحاب الجنة وأصحاب النار:**
{وَنَادَىٰ أَصْحَابُ الْجَنَّةِ أَصْحَابَ النَّارِ أَن قَدْ وَجَدْنَا مَا وَعَدَنَا رَبُّنَا حَقًّا فَهَلْ وَجَدتُّم مَّا وَعَدَ رَبُّكُمْ حَقًّا ۖ قَالُوا نَعَمْ} (الأعراف: 44).

اضغط على بطاقات الآيات أدناه لقراءة تفسيرها التفصيلي في كتب الميزان والأمثل والبرهان!`;
    }

    // 5. استفسارات بر الوالدين وحقوقهما وشواهد الأنبياء (الصريحة وغير الصريحة)
    if (normPrompt.includes("والد") || normPrompt.includes("ام") || normPrompt.includes("اب") || normPrompt.includes("احسان") || normPrompt.includes("رحم") || normPrompt.includes("اسره")) {
      return `### 👨‍👩‍👧‍👦 المعارف القرآنية الشاملة في بر الوالدين وحقوقهما
جمع القرآن الكريم بين التوحيد وبر الوالدين في 4 مواضع قاطعة، وبيّن حقوقهما بدلالات صريحة وتعبيرات غير صريحة تبرز عظمة الأم والأب:

1. **الاقتران بالتوحيد والنهي عن أدنى مراتب الأذى:**
{وَقَضَىٰ رَبُّكَ أَلَّا تَعْبُدُوا إِلَّا إِيَّاهُ وَبِالْوَالِدَيْنِ إِحْسَانًا ۚ إِمَّا يَبْلُغَنَّ عِندَكَ الْكِبَرَ أَحَدُهُمَا أَوْ كِلَاهُمَا فَلَا تَقُل لَّهُمَا أُفٍّ وَلَا تَنْهَرْهُمَا وَقُل لَّهُمَا قَوْلًا كَرِيمًا} (الإسراء: 23).
* **في فقه وروايات أهل البيت (ع):** روى الإمام الصادق (ع): *"لو علم الله لفظة أوجز في العقوق من (أفّ) لنهى عنها، وهو أدنى العقوق"*.

2. **العبارات الدلالية التي خصصت فضل الأم ومعاناتها (غير صريحة للوالدين معاً بل للأم):**
{وَوَصَّيْنَا الْإِنسَانَ بِوَالِدَيْهِ حَمَلَتْهُ أُمُّهُ وَهْنًا عَلَىٰ وَهْنٍ وَفِصَالُهُ فِي عَامَيْنِ أَنِ اشْكُرْ لِي وَلِوَالِدَيْكَ إِلَيَّ الْمَصِيرُ} (لقمان: 14)، وقوله: {حَمَلَتْهُ أُمُّهُ كُرْهًا وَوَضَعَتْهُ كُرْهًا} (الأحقاف: 15). بيّن صاحب **الميزان** أن تخصيص الأم بالذكر هو لما تحمّلته من أعباء الحمل والفصال التي لا يشاركها فيها الأب.

3. **شواهد بر الأنبياء (ع) بأمهاتهم وآبائهم (تعبيرات سياقية غير صريحة):**
* قول عيسى بن مريم (ع): {وَبَرًّا بِوَالِدَتِي وَلَمْ يَجْعَلْنِي جَبَّارًا شَقِيًّا} (مريم: 32).
* في شأن يحيى (ع): {وَبَرًّا بِوَالِدَيْهِ وَلَمْ يَكُن جَبَّارًا عَصِيًّا} (مريم: 14).
* إكرام يوسف الصديق (ع): {وَرَفَعَ أَبَوَيْهِ عَلَى الْعَرْشِ وَخَرُّوا لَهُ سُجَّدًا} (يوسف: 100).
* أدعية إبراهيم ونوح وسليمان (ع): {رَبَّنَا اغْفِرْ لِي وَلِوَالِدَيَّ}، {أَنْ أَشْكُرَ نِعْمَتَكَ الَّتِي أَنْعَمْتَ عَلَيَّ وَعَلَىٰ وَالِدَيَّ}.

تجد أدناه فهرساً موضوعياً شاملاً يضم **كافة الآيات القرآنية المتعلقة بالوالدين (30 آية كريمة)** سواء الصريحة أو ذات الدلالة المعنوية، مع إمكانية قراءة التفسير المقارن لكل آية مباشرة!`;
    }

    // 5. استفسارات الصبر والفرج وضيق الصدر
    if (normPrompt.includes("صبر") || normPrompt.includes("حزن") || normPrompt.includes("فرج") || normPrompt.includes("ضيق") || normPrompt.includes("هم") || normPrompt.includes("بلاء")) {
      return `### 🌿 التدبر في آيات الصبر والسكينة وتفريج الكروب
عند استقراء آيات القرآن وروايات أئمة أهل البيت (ع)، نجد بشائر عظيمة:
1. **قوله تعالى:** {فَإِنَّ مَعَ الْعُسْرِ يُسْرًا * إِنَّ مَعَ الْعُسْرِ يُسْرًا} - تكرار اليسر مع العسر المعرّف يدل على أن مع كل شدة يسرين، واليسر مقرون بالعسر زمنياً وليس بعده بفترات متباعدة.
2. **ذكر يونس (ع):** {لَّا إِلَٰهَ إِلَّا أَنتَ سُبْحَانَكَ إِنِّي كُنتُ مِنَ الظَّالِمِينَ}، رُوي عن الإمام الصادق (ع): *'عجبت لمن اغتم ولم يفزع إلى قوله تعالى: لا إله إلا أنت سبحانك إني كنت من الظالمين، فإني سمعت الله يعقبها: فاستجبنا له ونجيناه من الغم وكذلك ننجي المؤمنين'*.
3. **الطمأنينة:** {الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ}.`;
    }

    // 6. أحكام سجدات التلاوة والعزائم
    if (normPrompt.includes("سجده") || normPrompt.includes("عزائم") || normPrompt.includes("فقه")) {
      return `### ⚖️ أحكام سجدات التلاوة في الفقه الجعفري
في فقه مدرسة أهل البيت (ع):
* **عزائم السجود (السجدات الواجبة فوراً):** أربعة مواضع فقط في القرآن الكريم:
  1. سورة السجدة (الآية 15)
  2. سورة فصلت (الآية 37)
  3. سورة النجم (الآية 62)
  4. سورة العلق (الآية 19)
* **الحكم:** تجب السجدة فور الاستماع أو التلاوة، ويستحب فيها الذكر المأثور: *'سجدت لك يا رب تعبداً ورقاً، لا مستنكفاً ولا مستكبراً'*.
* باقي السجدات (11 موضعاً) مستحبة وليست واجبة.`;
    }

    // 7. الرد الذكي المفتوح لأي سؤال أو فكرة أخرى مع البحث في السياق
    return `### 📖 وقفة تدبرية حول: "${cleanPrompt}"
قال الإمام جعفر الصادق (عليه السلام):
*'إن هذا القرآن فيه منار الهدى ومصابيح الدجى، فليجل جالٍ بصره ويفتح للضياء نظره، فإن الفكر حياة قلب البصير'*.

لفهم هذه المسألة في ضوء القرآن وتفاسير العترة الطاهرة:
1. **الترابط القرآني:** آيات الذكر الحكيم يفسر بعضها بعضاً ويشهد بعضها لبعض كما يقرر العلامة الطباطبائي في تفسير الميزان.
2. **التفسير الروائي:** تكشف روايات أئمة أهل البيت (عليهم السلام) في تفسيري البرهان ونور الثقلين عن بطون الآيات وأسباب نزولها ومصاديقها الحية.

وقد استخرج لك المحرك الآيات القرآنية الوثيقة الصلة بهذا الموضوع، يمكنك استعراضها والتأمل في تفاسيرها بالأسفل!`;
  }
}

window.quranAI = new QuranAIEngine();
