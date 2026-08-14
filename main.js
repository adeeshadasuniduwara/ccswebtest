  import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
  import { getFirestore, collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, where, getDocs, doc, updateDoc, deleteDoc, setDoc, getDoc, runTransaction, Timestamp, limit }
    from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
  import {
    getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
    GoogleAuthProvider, signInWithPopup, signOut,
    onAuthStateChanged, updateProfile, setPersistence, browserLocalPersistence, sendPasswordResetEmail,
    linkWithCredential, updatePassword, EmailAuthProvider
  } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

  const firebaseConfig = {
    apiKey: "AIzaSyDVDXIOO1mOEZ8394NmkMWICGvA566VtVs",
    authDomain: "creative-canvas-13c73.firebaseapp.com",
    projectId: "creative-canvas-13c73",
    storageBucket: "creative-canvas-13c73.firebasestorage.app",
    messagingSenderId: "580448699959",
    appId: "1:580448699959:web:df3722bb883dd8a40ca1b2"
  };

  let db, reviewsCol, auth, firebaseReady = false;
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    reviewsCol = collection(db, "reviews");
    auth = getAuth(app);
    setPersistence(auth, browserLocalPersistence).catch((e) => console.error('Auth persistence error:', e));
    firebaseReady = firebaseConfig.apiKey !== "YOUR_API_KEY";
  } catch (e) {
    firebaseReady = false;
  }

  const ADMIN_EMAIL = 'adeeshadasuniduwara@gmail.com';
  const ordersCol = firebaseReady ? collection(db, "orders") : null;
  const bookingRequestsCol = firebaseReady ? collection(db, "bookingRequests") : null;
  const notificationsCol = firebaseReady ? collection(db, "notifications") : null;
  const packagePopularityCol = firebaseReady ? collection(db, "packagePopularity") : null;
  const productsCol = firebaseReady ? collection(db, "products") : null;
  const portfolioCol = firebaseReady ? collection(db, "portfolio") : null;
  const teamCol = firebaseReady ? collection(db, "team") : null;
  const packageImagesCol = firebaseReady ? collection(db, "packageImages") : null;
  const waitlistCol = firebaseReady ? collection(db, "waitlist") : null;
  const activityLogCol = firebaseReady ? collection(db, "activityLog") : null;
  const emailjsReady = window.EMAILJS_PUBLIC_KEY !== 'YOUR_EMAILJS_PUBLIC_KEY' && !!window.emailjs;

  const reviewsList = document.getElementById('reviewsList');
  const formMsg = document.getElementById('formMsg');

  if (!firebaseReady) {
    reviewsList.innerHTML = '<p class="review-empty">Reviews will appear here once the site owner connects Firebase (see instructions in the page source).</p>';
  }

  /* ---------------- Auth ---------------- */
  let currentUser = null;
  const refCodeFromUrl = new URLSearchParams(window.location.search).get('ref');
  let currentUserIsAdmin = false;
  let currentAdminPermissions = null; // null = default access set; array = owner-customized per-tab access
  let currentUserIsOwner = false;
  let pendingReferralDiscount = false;
  let selectedDiscountItemId = null;
  let referralDiscountPercent = null;
  const authModal = document.getElementById('authModal');
  const signInBtn = document.getElementById('signInBtn');
  const reviewSignInBtn = document.getElementById('reviewSignInBtn');
  const authClose = document.getElementById('authClose');
  const authMsg = document.getElementById('authMsg');
  const userBadge = document.getElementById('userBadge');
  const userAvatar = document.getElementById('userAvatar');
  const userNameLabel = document.getElementById('userNameLabel');
  const reviewSignedOut = document.getElementById('reviewSignedOut');
  const reviewFormEl = document.getElementById('reviewForm');

  function openAuthModal() { authModal.style.display = 'flex'; authMsg.textContent = ''; }
  function closeAuthModal() { authModal.style.display = 'none'; }
  signInBtn?.addEventListener('click', (e) => { e.preventDefault(); openAuthModal(); });
  reviewSignInBtn?.addEventListener('click', () => openAuthModal());
  authClose?.addEventListener('click', closeAuthModal);
  authModal?.addEventListener('click', (e) => { if (e.target === authModal) closeAuthModal(); });

  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const isSignIn = tab.dataset.tab === 'signin';
      document.getElementById('signInForm').style.display = isSignIn ? 'flex' : 'none';
      document.getElementById('signUpForm').style.display = isSignIn ? 'none' : 'flex';
      authMsg.textContent = '';
    });
  });

  document.getElementById('signInForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    authMsg.style.color = 'var(--muted)'; authMsg.textContent = 'Signing in…';
    try {
      await signInWithEmailAndPassword(auth, document.getElementById('siEmail').value.trim(), document.getElementById('siPassword').value);
      closeAuthModal();
      playWelcomeSpeech();
    } catch (err) {
      console.error('Sign-in error:', err.code, err.message);
      authMsg.style.color = 'var(--pink)';
      if (err.code === 'auth/too-many-requests') {
        authMsg.textContent = 'Too many failed attempts. Please wait a few minutes before trying again, or reset your password below.';
      } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        authMsg.textContent = 'Incorrect email or password. Please try again.';
      } else {
        authMsg.textContent = 'Could not sign in: ' + (err.code || err.message);
      }
    }
  });

  document.getElementById('forgotPasswordLink')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('siEmail').value.trim();
    if (!email) {
      authMsg.style.color = 'var(--pink)'; authMsg.textContent = 'Enter your email above first, then tap "Forgot password?" again.';
      return;
    }
    authMsg.style.color = 'var(--muted)'; authMsg.textContent = 'Sending reset link…';
    try {
      await sendPasswordResetEmail(auth, email);
      authMsg.style.color = 'var(--blue)'; authMsg.textContent = 'Password reset link sent to ' + email + '. Check your inbox.';
    } catch (err) {
      authMsg.style.color = 'var(--pink)'; authMsg.textContent = 'Could not send reset link: ' + (err.code || err.message);
    }
  });

  let pendingSignup = null; // { token, email, password, name, title, whatsapp }

  function genCode() { return Math.floor(100000 + Math.random() * 900000).toString(); }
  function genToken() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (Math.random().toString(36).slice(2) + Date.now());
  }
  async function sendPendingCode(token, email, code) {
    await setDoc(doc(db, 'pendingSignups', token), { code, email, createdAt: serverTimestamp() });
    if (emailjsReady) {
      try { await window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_OTP_TEMPLATE_ID, { to_email: email, email: email, otp_code: code }); }
      catch (e) { console.error('EmailJS send failed:', e); }
    } else {
      console.warn('EmailJS not configured — signup code for testing:', code);
    }
  }

  document.getElementById('sendSignupCodeBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('signupMsg');
    const title = document.getElementById('suTitle').value;
    const name = document.getElementById('suName').value.trim();
    const email = document.getElementById('suEmail').value.trim();
    const password = document.getElementById('suPassword').value;
    const whatsapp = document.getElementById('suWhatsapp').value.trim();
    if (!title || !name || !email || !password || !whatsapp) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Please fill in every field.'; return;
    }
    if (password.length < 6) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Password must be at least 6 characters.'; return;
    }
    if (!/^[0-9+ ]{9,15}$/.test(whatsapp)) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Please enter a valid WhatsApp number with country code.'; return;
    }
    if (localStorage.getItem('ccs-device-account-created') === '1') {
      msg.style.color = 'var(--pink)';
      msg.textContent = 'An account has already been created on this device. Only one account per device is allowed — please sign in instead, or contact us if this is a mistake.';
      return;
    }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Sending code…';
    try {
      const token = genToken();
      const code = genCode();
      await sendPendingCode(token, email, code);
      pendingSignup = { token, email, password, name, title, whatsapp };
      document.getElementById('signupEmailLabel').textContent = email;
      document.getElementById('signUpStep1').style.display = 'none';
      document.getElementById('signUpStep2').style.display = 'flex';
      msg.style.color = 'var(--muted)';
      msg.textContent = emailjsReady ? '' : 'Email not configured — check the browser console for your code.';
    } catch (err) {
      console.error('Send code error:', err);
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not send code. Please try again.';
    }
  });

  document.getElementById('completeSignupBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('signupMsg');
    const entered = document.getElementById('signupOtpInput').value.trim();
    if (!pendingSignup) return;
    msg.style.color = 'var(--muted)'; msg.textContent = 'Verifying…';
    try {
      const snap = await getDoc(doc(db, 'pendingSignups', pendingSignup.token));
      if (!snap.exists() || snap.data().code !== entered) {
        msg.style.color = 'var(--pink)'; msg.textContent = 'Incorrect code. Please try again.';
        return;
      }
      const cred = await createUserWithEmailAndPassword(auth, pendingSignup.email, pendingSignup.password);
      await updateProfile(cred.user, { displayName: pendingSignup.name });
      const newUserDoc = {
        title: pendingSignup.title, name: pendingSignup.name, email: pendingSignup.email,
        whatsapp: pendingSignup.whatsapp, emailVerified: true,
        referralRequestStatus: 'none', referralActive: false, referralCode: null, hasReferralDiscount: false,
        createdAt: serverTimestamp(), lastLogin: serverTimestamp()
      };
      if (refCodeFromUrl) {
        try {
          const refQ = query(usersCol, where('referralCode', '==', refCodeFromUrl));
          const refSnap = await getDocs(refQ);
          if (!refSnap.empty) {
            newUserDoc.referredBy = refSnap.docs[0].id;
            newUserDoc.referredByCode = refCodeFromUrl;
            newUserDoc.referredAt = serverTimestamp();
          }
        } catch (e) { /* non-critical */ }
      }
      await setDoc(doc(db, 'users', cred.user.uid), newUserDoc);
      await deleteDoc(doc(db, 'pendingSignups', pendingSignup.token));
      localStorage.setItem('ccs-device-account-created', '1');
      pendingSignup = null;
      document.getElementById('signUpForm').reset();
      document.getElementById('signUpStep1').style.display = 'flex';
      document.getElementById('signUpStep2').style.display = 'none';
      closeAuthModal();
      playWelcomeSpeech();
    } catch (err) {
      console.error('Sign-up error:', err.code, err.message);
      msg.style.color = 'var(--pink)';
      msg.textContent = 'Could not create account: ' + (err.code || err.message);
    }
  });

  document.getElementById('resendSignupCode')?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!pendingSignup) return;
    const msg = document.getElementById('signupMsg');
    msg.style.color = 'var(--muted)'; msg.textContent = 'Sending new code…';
    try {
      const code = genCode();
      await sendPendingCode(pendingSignup.token, pendingSignup.email, code);
      msg.style.color = 'var(--blue)'; msg.textContent = 'New code sent!';
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not resend code.';
    }
  });

  document.getElementById('editSignupDetails')?.addEventListener('click', (e) => {
    e.preventDefault();
    pendingSignup = null;
    document.getElementById('signUpStep1').style.display = 'flex';
    document.getElementById('signUpStep2').style.display = 'none';
    document.getElementById('signupMsg').textContent = '';
  });

  document.getElementById('googleBtn')?.addEventListener('click', async () => {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); closeAuthModal(); playWelcomeSpeech(); }
    catch (err) {
      console.error('Google sign-in error:', err.code, err.message);
      authMsg.style.color = 'var(--pink)';
      authMsg.textContent = 'Google sign-in failed: ' + (err.code || err.message);
    }
  });

  document.getElementById('signOutBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    await signOut(auth);
    userBadge.classList.remove('open');
  });

  document.getElementById('verifyEmailBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    if (!currentUser) return;
    otpTargetUid = currentUser.uid;
    await sendOtpCode(currentUser.uid, currentUser.email);
    openOtpModal(currentUser.email);
  });

  const editProfileModal = document.getElementById('editProfileModal');
  let epPhotoData = null;
  function setAvatarDisplay(el, photo, initial) {
    el.innerHTML = photo ? `<img src="${photo}" alt="">` : '';
    if (!photo) el.textContent = initial;
  }

  document.getElementById('editProfileBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    if (!currentUser) return;
    const msg = document.getElementById('editProfileMsg');
    msg.textContent = '';
    epPhotoData = null;
    document.getElementById('epName').value = currentUser.displayName || '';
    document.getElementById('epTitle').value = '';
    document.getElementById('epWhatsapp').value = '';
    const previewWrap = document.getElementById('epPhotoPreviewWrap');
    previewWrap.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
    try {
      const uSnap = await getDoc(doc(db, 'users', currentUser.uid));
      if (uSnap.exists()) {
        const d = uSnap.data();
        document.getElementById('epTitle').value = d.title || '';
        document.getElementById('epWhatsapp').value = d.whatsapp || '';
        if (d.photo) { previewWrap.innerHTML = `<img src="${d.photo}" alt="">`; epPhotoData = d.photo; }
      }
    } catch (err) { /* non-critical */ }
    const setPwBox = document.getElementById('setPasswordBox');
    if (currentUserIsAdmin) {
      setPwBox.style.display = 'block';
      const hasPassword = currentUser.providerData.some(p => p.providerId === 'password');
      document.getElementById('setPasswordLabel').textContent = hasPassword
        ? 'Change your password (used for signing in with Email + Password, e.g. in the desktop Admin app).'
        : 'Add a password to your account so you can also sign in with Email + Password (useful for the desktop Admin app, where Google sign-in isn\'t supported).';
      document.getElementById('setPasswordBtn').textContent = hasPassword ? 'Change Password' : 'Set Password';
    } else {
      setPwBox.style.display = 'none';
    }
    editProfileModal.style.display = 'flex';
  });
  document.getElementById('editProfileClose')?.addEventListener('click', () => { editProfileModal.style.display = 'none'; });
  editProfileModal?.addEventListener('click', (e) => { if (e.target === editProfileModal) editProfileModal.style.display = 'none'; });

  document.getElementById('setPasswordBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('setPasswordMsg');
    const newPw = document.getElementById('newAccountPassword').value;
    if (!newPw || newPw.length < 6) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please enter at least 6 characters.'; return; }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      const hasPassword = currentUser.providerData.some(p => p.providerId === 'password');
      if (hasPassword) {
        await updatePassword(currentUser, newPw);
      } else {
        const credential = EmailAuthProvider.credential(currentUser.email, newPw);
        await linkWithCredential(currentUser, credential);
      }
      msg.style.color = 'var(--blue)'; msg.textContent = 'Done! You can now sign in with Email + Password too — use ' + currentUser.email + '.';
      document.getElementById('newAccountPassword').value = '';
      document.getElementById('setPasswordBtn').textContent = 'Change Password';
      document.getElementById('setPasswordLabel').textContent = 'Change your password (used for signing in with Email + Password, e.g. in the desktop Admin app).';
    } catch (err) {
      if (err.code === 'auth/requires-recent-login') {
        msg.style.color = 'var(--pink)'; msg.textContent = 'For security, please sign out and sign in again with Google first, then retry this.';
      } else {
        msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save: ' + (err.code || err.message);
      }
    }
  });

  document.getElementById('epPhoto')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file, 300, 0.75);
    epPhotoData = dataUrl;
    document.getElementById('epPhotoPreviewWrap').innerHTML = `<img src="${dataUrl}" alt="">`;
  });

  document.getElementById('editProfileForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('editProfileMsg');
    const name = document.getElementById('epName').value.trim();
    const title = document.getElementById('epTitle').value;
    const whatsapp = document.getElementById('epWhatsapp').value.trim();
    if (whatsapp && !/^[0-9+ ]{9,15}$/.test(whatsapp)) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Please enter a valid WhatsApp number.'; return;
    }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      await updateProfile(currentUser, { displayName: name });
      await updateDoc(doc(db, 'users', currentUser.uid), { name, title, whatsapp, photo: epPhotoData || null });
      userNameLabel.textContent = name;
      setAvatarDisplay(userAvatar, epPhotoData, name.charAt(0).toUpperCase());
      msg.style.color = 'var(--blue)'; msg.textContent = 'Saved!';
      setTimeout(() => { editProfileModal.style.display = 'none'; }, 800);
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save changes.';
    }
  });

  function isMobileNav() { return window.innerWidth <= 1320; }

  userBadge?.addEventListener('click', (e) => {
    if (e.target.id === 'signOutBtn' || e.target.id === 'myReviewsBtn') return;
    if (isMobileNav()) {
      openMobileAccountSheet();
      return;
    }
    userBadge.classList.toggle('open');
  });
  document.addEventListener('click', (e) => {
    if (userBadge && !userBadge.contains(e.target)) userBadge.classList.remove('open');
  });

  const mobileSheet = document.getElementById('mobileAccountSheet');
  function openMobileAccountSheet() {
    document.getElementById('mSheetAvatar').innerHTML = userAvatar.innerHTML;
    document.getElementById('mSheetName').textContent = document.getElementById('userNameLabel').textContent;
    document.getElementById('mVerifyEmailBtn').style.display = document.getElementById('verifyEmailBtn').style.display;
    document.getElementById('mAdminBtn').style.display = document.getElementById('adminBtn').style.display;
    document.getElementById('mMyOrdersBtn').style.display = document.getElementById('myOrdersBtn').style.display;
    document.getElementById('mMyReviewsBtn').style.display = document.getElementById('myReviewsBtn').style.display;
    document.getElementById('mReferralsBtn').style.display = document.getElementById('referralsBtn').style.display;
    document.getElementById('mWalletBtn').style.display = document.getElementById('walletBtn').style.display;
    mobileSheet.style.display = 'flex';
  }
  function closeMobileAccountSheet() { mobileSheet.style.display = 'none'; }
  document.getElementById('mSheetClose')?.addEventListener('click', closeMobileAccountSheet);
  mobileSheet?.addEventListener('click', (e) => { if (e.target === mobileSheet) closeMobileAccountSheet(); });

  // Each mobile sheet item reuses the real desktop button's logic — no duplicated code
  const mobileSheetMap = [
    ['mEditProfileBtn', 'editProfileBtn'], ['mMyOrdersBtn', 'myOrdersBtn'], ['mMyReviewsBtn', 'myReviewsBtn'],
    ['mReferralsBtn', 'referralsBtn'], ['mWalletBtn', 'walletBtn'], ['mVerifyEmailBtn', 'verifyEmailBtn'], ['mAdminBtn', 'adminBtn'], ['mSignOutBtn', 'signOutBtn']
  ];
  mobileSheetMap.forEach(([mobileId, realId]) => {
    document.getElementById(mobileId)?.addEventListener('click', (e) => {
      e.preventDefault();
      closeMobileAccountSheet();
      setTimeout(() => document.getElementById(realId)?.click(), 250);
    });
  });

  /* ---------------- Welcome Speech (login/signup only, max 3/day per device) ---------------- */
  const welcomeSpeechText = "Welcome to Creative Canvas Studio. This is Sri Lanka's very own story, built by hands that believe great memories deserve great craftsmanship. From the very first click of the shutter, to the moment a drone lifts into the sky, to the final frame of a wedding film — we pour our heart into every shot, so that your moments live on forever. You're not just booking a service today. For the first time in Sri Lanka, you're stepping into an all-in-one online studio, where photography, videography, dronography and editing come together, all in one place, all online, all for you. Thank you for choosing Creative Canvas Studio. Let's create something beautiful, together.";

  function canPlayWelcomeSpeechToday() {
    return true; // no daily limit — always plays on sign in/sign up, as requested
  }
  function recordWelcomeSpeechPlay() {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const raw = JSON.parse(localStorage.getItem('ccs-welcome-speech') || '{}');
      const count = raw.date === today ? (raw.count || 0) + 1 : 1;
      localStorage.setItem('ccs-welcome-speech', JSON.stringify({ date: today, count }));
    } catch (e) { /* non-critical */ }
  }

  // The correct-language AI voice file plays for everyone — consistent quality everywhere,
  // instead of each browser's own robotic voice. Picks EN or SI based on the site's language toggle.
  function getWelcomeVoiceAudio() {
    const lang = localStorage.getItem('ccs-lang') || 'en';
    return document.getElementById(lang === 'si' ? 'welcomeVoiceAudioSi' : 'welcomeVoiceAudioEn');
  }
  function playWelcomeSpeech() {
    if (!canPlayWelcomeSpeechToday()) return;
    const audio = getWelcomeVoiceAudio();
    if (!audio) return;
    try {
      audio.currentTime = 0;
      audio.play().then(() => {
        recordWelcomeSpeechPlay();
        showSpeechMuteButton();
      }).catch(() => { /* autoplay blocked — first-interaction fallback below will retry */ });
    } catch (e) { /* non-critical */ }
  }

  function showSpeechMuteButton() {
    const btn = document.getElementById('speechMuteBtn');
    if (btn) btn.style.display = 'flex';
  }
  function hideSpeechMuteButton() {
    const btn = document.getElementById('speechMuteBtn');
    if (btn) btn.style.display = 'none';
  }
  document.getElementById('welcomeVoiceAudioEn')?.addEventListener('ended', hideSpeechMuteButton);
  document.getElementById('welcomeVoiceAudioSi')?.addEventListener('ended', hideSpeechMuteButton);
  document.getElementById('speechMuteBtn')?.addEventListener('click', () => {
    ['welcomeVoiceAudioEn', 'welcomeVoiceAudioSi'].forEach(id => {
      const a = document.getElementById(id);
      if (a) { a.pause(); a.currentTime = 0; }
    });
    hideSpeechMuteButton();
  });

  // Try to play on page load too (in addition to login/signup)
  playWelcomeSpeech();
  // Safety net: browsers block audio from starting without a user gesture first —
  // if that happens, play it on the very first tap/click/key press instead.
  function firstInteractionSpeechFallback() {
    const audio = getWelcomeVoiceAudio();
    if (canPlayWelcomeSpeechToday() && audio && audio.paused) {
      playWelcomeSpeech();
    }
    ['click', 'touchstart', 'keydown'].forEach(evt => document.removeEventListener(evt, firstInteractionSpeechFallback));
  }
  ['click', 'touchstart', 'keydown'].forEach(evt => document.addEventListener(evt, firstInteractionSpeechFallback, { once: false }));

  /* ---------------- Background Music — fully independent of speech, keeps playing/looping
     from login until the tab is refreshed or the user mutes it themselves. ---------------- */
  let musicUserMuted = false;
  let musicStartAttempted = false;

  function preloadBackgroundMusic() {
    const music = document.getElementById('bgMusic');
    if (!music) return;
    try { music.load(); } catch (e) { /* non-critical */ }
  }

  function startBackgroundMusic() {
    const music = document.getElementById('bgMusic');
    const toggle = document.getElementById('bgMusicToggle');
    if (!music || musicUserMuted) return;
    musicStartAttempted = true;
    toggle.style.display = 'flex';
    if (!music.paused) return; // already playing — don't restart/refade
    const targetVolume = 0.35;
    music.volume = 0;
    music.play().then(() => {
      document.getElementById('bgMusicLabel').textContent = 'Music On';
      let vol = 0;
      const fade = setInterval(() => {
        vol = Math.min(targetVolume, vol + 0.03);
        music.volume = vol;
        if (vol >= targetVolume) clearInterval(fade);
      }, 80);
    }).catch(() => { /* autoplay blocked — first-interaction fallback below will retry */ });
  }

  // Try immediately on load, then keep retrying on the first user interaction until it
  // actually starts (covers every browser's autoplay policy without needing speech to finish).
  preloadBackgroundMusic();
  startBackgroundMusic();
  function firstInteractionMusicFallback() {
    const music = document.getElementById('bgMusic');
    if (music && music.paused && !musicUserMuted) startBackgroundMusic();
  }
  ['click', 'touchstart', 'keydown'].forEach(evt => document.addEventListener(evt, firstInteractionMusicFallback, { once: false }));

  document.getElementById('bgMusicToggle')?.addEventListener('click', () => {
    const music = document.getElementById('bgMusic');
    const label = document.getElementById('bgMusicLabel');
    if (music.paused) {
      musicUserMuted = false;
      music.play(); music.volume = 0.35;
      label.textContent = 'Music On';
    } else {
      musicUserMuted = true;
      music.pause();
      label.textContent = 'Music Off';
    }
  });

  /* ---------------- Notification System (bell + beep) ---------------- */
  function playNotifBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;
      [0, 0.18].forEach((delay, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i === 0 ? 880 : 1046.5, now + delay);
        gain.gain.setValueAtTime(0, now + delay);
        gain.gain.linearRampToValueAtTime(0.35, now + delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.4);
      });
    } catch (e) { /* non-critical */ }
  }

  async function createNotification(recipientType, recipientKey, message) {
    if (!firebaseReady) return;
    try {
      await addDoc(notificationsCol, {
        recipientType, recipientEmail: recipientType === 'customer' ? recipientKey : null, message, read: false, createdAt: serverTimestamp()
      });
    } catch (e) { console.error('Could not create notification:', e); }
  }

  let notifUnsub = null;
  let notifFirstSnapshot = true;
  function startNotificationListener() {
    if (!firebaseReady || !currentUser) return;
    if (notifUnsub) notifUnsub();
    notifFirstSnapshot = true;
    const q = currentUserIsAdmin
      ? query(notificationsCol, where('recipientType', '==', 'admin'), orderBy('createdAt', 'desc'), limit(30))
      : query(notificationsCol, where('recipientType', '==', 'customer'), where('recipientEmail', '==', currentUser.email), orderBy('createdAt', 'desc'), limit(30));
    document.getElementById('notifBellWrap').style.display = 'block';
    notifUnsub = onSnapshot(q, (snap) => {
      const items = [];
      let unread = 0;
      snap.forEach(d => { const n = d.data(); items.push({ id: d.id, ...n }); if (!n.read) unread++; });
      renderNotifDropdown(items);
      const badge = document.getElementById('notifBadge');
      badge.textContent = unread;
      badge.style.display = unread > 0 ? 'flex' : 'none';
      if (!notifFirstSnapshot) {
        snap.docChanges().forEach(change => {
          if (change.type === 'added') {
            playNotifBeep();
            const btn = document.getElementById('notifBellBtn');
            btn.classList.remove('ringing'); void btn.offsetWidth; btn.classList.add('ringing');
          }
        });
      }
      notifFirstSnapshot = false;
    });
  }
  function stopNotificationListener() {
    if (notifUnsub) { notifUnsub(); notifUnsub = null; }
    document.getElementById('notifBellWrap').style.display = 'none';
  }

  function renderNotifDropdown(items) {
    const list = document.getElementById('notifList');
    if (!items.length) { list.innerHTML = '<p style="color:var(--muted);font-size:13px;padding:16px;">No notifications yet.</p>'; return; }
    list.innerHTML = items.map(n => {
      const time = n.createdAt && n.createdAt.toDate ? n.createdAt.toDate().toLocaleString() : '';
      return `<div class="notif-item ${n.read ? '' : 'unread'}">${escapeHtml(n.message)}<span class="notif-time">${time}</span></div>`;
    }).join('');
  }

  document.getElementById('notifBellBtn')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const dropdown = document.getElementById('notifDropdown');
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open') && firebaseReady && currentUser) {
      // Mark all currently-listed notifications as read
      try {
        const q = currentUserIsAdmin
          ? query(notificationsCol, where('recipientType', '==', 'admin'), where('read', '==', false))
          : query(notificationsCol, where('recipientType', '==', 'customer'), where('recipientEmail', '==', currentUser.email), where('read', '==', false));
        const snap = await getDocs(q);
        snap.forEach(d => updateDoc(doc(db, 'notifications', d.id), { read: true }));
      } catch (e2) { /* non-critical */ }
    }
  });
  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('notifDropdown');
    if (dropdown && !e.target.closest('.notif-bell-wrap')) dropdown.classList.remove('open');
  });

  function showGreetToast(msg) {
    const t = document.getElementById('greetToast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 6000);
  }

  function timeGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    if (h < 21) return 'Good evening';
    return 'Good night';
  }

  const usersCol = firebaseReady ? collection(db, 'users') : null;

  /* ---------------- Email OTP Verification ---------------- */
  let otpTargetUid = null;
  function genOtpCode() { return Math.floor(100000 + Math.random() * 900000).toString(); }

  async function sendOtpCode(uid, email) {
    const code = genOtpCode();
    await setDoc(doc(db, 'otpCodes', uid), { code, email, createdAt: serverTimestamp() });
    if (emailjsReady) {
      try {
        await window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_OTP_TEMPLATE_ID, { to_email: email, email: email, otp_code: code });
      } catch (e) { console.error('EmailJS OTP send failed:', e); }
    } else {
      console.warn('EmailJS not configured — OTP code for testing:', code);
    }
  }

  function openOtpModal(email) {
    document.getElementById('otpEmailLabel').textContent = email;
    document.getElementById('otpCodeInput').value = '';
    document.getElementById('otpMsg').textContent = emailjsReady ? '' : 'Email sending isn\'t configured yet — check the browser console for your code.';
    document.getElementById('otpMsg').style.color = 'var(--muted)';
    document.getElementById('otpModal').style.display = 'flex';
  }

  document.getElementById('otpClose')?.addEventListener('click', () => { document.getElementById('otpModal').style.display = 'none'; });
  document.getElementById('otpModal')?.addEventListener('click', (e) => { if (e.target.id === 'otpModal') e.target.style.display = 'none'; });

  // Pressing Enter in any of these input fields clicks their associated button —
  // matches natural form behavior even though these aren't wrapped in <form> tags.
  function wireEnterToClick(inputIds, buttonId) {
    const btn = document.getElementById(buttonId);
    if (!btn) return;
    inputIds.forEach(id => {
      const input = document.getElementById(id);
      if (!input) return;
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); btn.click(); }
      });
    });
  }
  wireEnterToClick(['otpCodeInput'], 'otpVerifyBtn');
  wireEnterToClick(['walletSearchEmail'], 'walletSearchBtn');
  wireEnterToClick(['walletPercent', 'walletNote'], 'walletSaveBtn');
  wireEnterToClick(['suName', 'suEmail', 'suPassword', 'suWhatsapp'], 'sendSignupCodeBtn');
  wireEnterToClick(['signupOtpInput'], 'completeSignupBtn');
  wireEnterToClick(['newAccountPassword'], 'setPasswordBtn');
  wireEnterToClick(['adminCodeInput'], 'adminCodeSubmit');

  document.getElementById('otpVerifyBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('otpMsg');
    const entered = document.getElementById('otpCodeInput').value.trim();
    if (!otpTargetUid) return;
    msg.style.color = 'var(--muted)'; msg.textContent = 'Checking…';
    try {
      const snap = await getDoc(doc(db, 'otpCodes', otpTargetUid));
      if (!snap.exists() || snap.data().code !== entered) {
        msg.style.color = 'var(--pink)'; msg.textContent = 'Incorrect code. Please try again.';
        return;
      }
      await updateDoc(doc(db, 'users', otpTargetUid), { emailVerified: true });
      await deleteDoc(doc(db, 'otpCodes', otpTargetUid));
      msg.style.color = 'var(--blue)'; msg.textContent = 'Email verified!';
      document.getElementById('verifyEmailBtn').style.display = 'none';
      setTimeout(() => { document.getElementById('otpModal').style.display = 'none'; }, 900);
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Something went wrong. Please try again.';
    }
  });

  document.getElementById('otpResendLink')?.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!otpTargetUid || !currentUser) return;
    document.getElementById('otpMsg').style.color = 'var(--muted)';
    document.getElementById('otpMsg').textContent = 'Sending new code…';
    await sendOtpCode(otpTargetUid, currentUser.email);
    document.getElementById('otpMsg').textContent = 'New code sent!';
  });

  function getSLDateString() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
  }

  // Admin Panel inactivity auto-close — closes the panel (not a full sign-out) after 15
  // minutes with no clicks/typing inside it, so a forgotten open tab doesn't stay exposed.
  let adminIdleTimer = null;
  function resetAdminIdleTimer() {
    if (adminIdleTimer) clearTimeout(adminIdleTimer);
    if (adminModal.style.display !== 'flex') return;
    adminIdleTimer = setTimeout(() => {
      adminModal.style.display = 'none';
      document.body.style.overflow = '';
      showGreetToast('🔒 Admin Panel closed after 15 minutes of inactivity.');
    }, 15 * 60 * 1000);
  }

  if (firebaseReady) {
    function checkDailyAutoLogout() {
      if (!auth.currentUser) return;
      const today = getSLDateString();
      const lastActive = localStorage.getItem('ccs-last-active-date');
      if (lastActive && lastActive !== today) {
        signOut(auth);
        showGreetToast('🌙 You were signed out at midnight (Sri Lanka time) for security. Please sign in again.');
      }
      localStorage.setItem('ccs-last-active-date', today);
    }
    setInterval(checkDailyAutoLogout, 60000);

    onAuthStateChanged(auth, async (user) => {
      currentUser = user;
      if (user) {
        checkDailyAutoLogout();
        signInBtn.style.display = 'none';
        userBadge.style.display = 'flex';
        const label = user.displayName || (user.email ? user.email.split('@')[0] : 'Account');
        userNameLabel.textContent = label;
        setAvatarDisplay(userAvatar, user.photoURL || null, label.charAt(0).toUpperCase());
        reviewSignedOut.style.display = 'none';
        reviewFormEl.style.display = 'flex';
        document.getElementById('revName').value = user.displayName || label;

        // Load/create user profile doc (title + last login + custom email verification) for greeting
        try {
          const uRef = doc(db, 'users', user.uid);
          const uSnap = await getDoc(uRef);
          let title = '', wasReturning = false, verified = true;
          const isPasswordAccount = user.providerData.some(p => p.providerId === 'password');
          if (uSnap.exists()) {
            const d = uSnap.data();
            title = d.title || '';
            wasReturning = !!d.lastLogin;
            verified = isPasswordAccount ? !!d.emailVerified : true;
            pendingReferralDiscount = !!d.hasReferralDiscount;
            if (d.photo) setAvatarDisplay(userAvatar, d.photo, label.charAt(0).toUpperCase());
            await updateDoc(uRef, { lastLogin: serverTimestamp() });
          } else {
            verified = !isPasswordAccount; // Google/Facebook are pre-verified; email/password accounts go through the OTP flow at signup
            await setDoc(uRef, { title: '', name: label, email: user.email, emailVerified: verified, referralRequestStatus: 'none', referralActive: false, referralCode: null, hasReferralDiscount: false, createdAt: serverTimestamp(), lastLogin: serverTimestamp() });
            localStorage.setItem('ccs-device-account-created', '1');
          }
          renderCart();
          otpTargetUid = user.uid;
          document.getElementById('verifyEmailBtn').style.display = verified ? 'none' : 'block';
          const salutation = title ? `${title === 'Mr' ? 'Mr.' : title === 'Mrs' ? 'Mrs.' : title === 'Ms' ? 'Ms.' : 'Miss'} ${(user.displayName || label).split(' ').slice(-1)[0]}` : (user.displayName || label);
          showGreetToast(`${timeGreeting()}, ${salutation}${wasReturning ? ' — Welcome back!' : '!'}`);
        } catch (e) { /* non-critical */ }

        // Admin role check (owner or added admin)
        try {
          const adminSnap = user.email === ADMIN_EMAIL ? null : await getDoc(doc(db, 'admins', user.email));
          currentUserIsAdmin = (user.email === ADMIN_EMAIL) || (adminSnap && adminSnap.exists());
          currentUserIsOwner = (user.email === ADMIN_EMAIL);
          currentAdminPermissions = (adminSnap && adminSnap.exists() && Array.isArray(adminSnap.data().permissions)) ? adminSnap.data().permissions : null;
        } catch (e) {
          currentUserIsAdmin = (user.email === ADMIN_EMAIL);
          currentUserIsOwner = (user.email === ADMIN_EMAIL);
          currentAdminPermissions = null;
        }
        document.getElementById('adminBtn').style.display = currentUserIsAdmin ? 'block' : 'none';
        document.getElementById('myOrdersBtn').style.display = currentUserIsAdmin ? 'none' : 'block';
        document.getElementById('myReviewsBtn').style.display = currentUserIsAdmin ? 'none' : 'block';
        document.getElementById('walletBtn').style.display = (!currentUserIsAdmin && pendingReferralDiscount) ? 'block' : 'none';
        applyReferralVisibility();
        updateOwnerOnlyVisibility();
        bindCalendarAdminClicks();
        if (currentUserIsAdmin) checkAdminWarningBanner();
        if (currentUserIsOwner) checkMonthlyReferralReset();
        startNotificationListener();
      } else {
        signInBtn.style.display = 'inline-flex';
        userBadge.style.display = 'none';
        reviewSignedOut.style.display = 'block';
        reviewFormEl.style.display = 'none';
        currentUserIsAdmin = false;
        currentUserIsOwner = false;
        bindCalendarAdminClicks();
        applyReferralVisibility();
        stopNotificationListener();
      }
    });
  }

  /* ---------------- My Reviews ---------------- */
  let allReviewDocs = [];
  const myReviewsModal = document.getElementById('myReviewsModal');
  document.getElementById('myReviewsBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    const list = document.getElementById('myReviewsList');
    const mine = allReviewDocs.filter(r => currentUser && r.uid === currentUser.uid);
    list.innerHTML = mine.length
      ? mine.map(d => `
          <div class="my-review-item">
            <span class="review-stars">${'★'.repeat(d.rating)}${'☆'.repeat(5 - d.rating)}</span>
            <p>${escapeHtml(d.comment || '')}</p>
          </div>`).join('')
      : '<p style="color:var(--muted);font-size:14px;">You haven\'t left a review yet.</p>';
    myReviewsModal.style.display = 'flex';
  });
  document.getElementById('myReviewsClose')?.addEventListener('click', () => { myReviewsModal.style.display = 'none'; });
  myReviewsModal?.addEventListener('click', (e) => { if (e.target === myReviewsModal) myReviewsModal.style.display = 'none'; });

  /* ---------------- Referral Program (customer side) ---------------- */
  const referralModal = document.getElementById('referralModal');
  function closeReferralModal() { referralModal.style.display = 'none'; }
  document.getElementById('referralClose')?.addEventListener('click', closeReferralModal);
  referralModal?.addEventListener('click', (e) => { if (e.target === referralModal) closeReferralModal(); });

  async function sendReferralRequestEmail(name, email) {
    if (window.emailjs && window.EMAILJS_SERVICE_ID && window.EMAILJS_SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID"
        && window.EMAILJS_REFERRAL_REQUEST_TEMPLATE_ID && window.EMAILJS_REFERRAL_REQUEST_TEMPLATE_ID !== "YOUR_EMAILJS_REFERRAL_REQUEST_TEMPLATE_ID") {
      try { await window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_REFERRAL_REQUEST_TEMPLATE_ID, { customer_name: name, customer_email: email }); }
      catch (e) { console.error('Referral request email failed:', e); }
    }
    // Auto-reply straight to the customer confirming we received their request
    if (window.emailjs && window.EMAILJS_SERVICE_ID && window.EMAILJS_SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID"
        && window.EMAILJS_REFERRAL_REQUEST_AUTOREPLY_TEMPLATE_ID && window.EMAILJS_REFERRAL_REQUEST_AUTOREPLY_TEMPLATE_ID !== "YOUR_EMAILJS_REFERRAL_REQUEST_AUTOREPLY_TEMPLATE_ID") {
      try { await window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_REFERRAL_REQUEST_AUTOREPLY_TEMPLATE_ID, { to_email: email, email: email, customer_name: name }); }
      catch (e) { console.error('Referral auto-reply email failed:', e); }
    }
  }
  async function sendReferralApprovedEmail(email, name, link) {
    if (window.emailjs && window.EMAILJS_SERVICE_ID && window.EMAILJS_SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID"
        && window.EMAILJS_REFERRAL_APPROVED_TEMPLATE_ID && window.EMAILJS_REFERRAL_APPROVED_TEMPLATE_ID !== "YOUR_EMAILJS_REFERRAL_APPROVED_TEMPLATE_ID") {
      try { await window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_REFERRAL_APPROVED_TEMPLATE_ID, { to_email: email, email: email, customer_name: name, referral_link: link }); }
      catch (e) { console.error('Referral approved email failed:', e); }
    }
  }

  function showReferralPopup(text) {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 22px;font-size:13.5px;font-weight:600;z-index:500;box-shadow:0 20px 40px -12px rgba(0,0,0,0.5);max-width:90%;text-align:center;';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .5s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 500); }, 4000);
  }

  async function renderReferralModal() {
    const body = document.getElementById('referralBody');
    if (!currentUser) { body.innerHTML = '<p style="color:var(--muted);font-size:14px;">Please sign in first.</p>'; return; }
    body.innerHTML = '<p style="color:var(--muted);font-size:14px;">Loading…</p>';
    try {
      const uSnap = await getDoc(doc(db, 'users', currentUser.uid));
      const d = uSnap.exists() ? uSnap.data() : {};
      if (d.referralActive && d.referralCode) {
        const link = `${window.location.origin}${window.location.pathname}?ref=${d.referralCode}`;
        const countSnap = await getDocs(query(usersCol, where('referredBy', '==', currentUser.uid)));
        body.innerHTML = `
          <p style="color:var(--muted);font-size:13.5px;margin-bottom:6px;">You're in! Share your link — every friend who books with us counts toward the monthly leaderboard.</p>
          <div class="ref-link-box"><span id="refLinkText">${link}</span><button type="button" class="copy-btn" data-copy="${link}">Copy</button></div>
          <div class="ref-stat-row">
            <div><div class="val">${countSnap.size}</div><div class="lbl">Total Referred</div></div>
            <div><div class="val">${d.hasReferralDiscount ? '🎉' : '—'}</div><div class="lbl">${d.hasReferralDiscount ? 'Discount Ready!' : 'No discount yet'}</div></div>
          </div>
          ${d.hasReferralDiscount ? '<p style="font-size:12.5px;color:var(--gold-text);">You won last month\'s leaderboard! Add a package to your cart to see your surprise discount at checkout.</p>' : ''}
        `;
        body.querySelectorAll('.copy-btn').forEach(btn => btn.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = 'Copied!'; setTimeout(() => btn.textContent = 'Copy', 1500); } catch (e) {}
        }));
      } else if (d.referralRequestStatus === 'requested') {
        body.innerHTML = `<p style="color:var(--gold-text);font-size:14px;">⏳ Your request is pending review. We'll get back to you within a day or two!</p>`;
      } else {
        const waMsg = `Hi Creative Canvas Studio! 🎨✨\n\nI'd love to join your Referral Program and start sharing your amazing work with friends and family.\n\nCould you please set up my referral account?\n\nMy name: ${currentUser.displayName || ''}\nMy email: ${currentUser.email}\n\nLooking forward to it! 🙌`;
        body.innerHTML = `
          <p style="color:var(--muted);font-size:13.5px;margin-bottom:18px;">Want to join our Referral Program? Send us a quick request and our team will set you up within a day or two — we'll notify ourselves by email and WhatsApp so nothing gets missed.</p>
          <a href="https://wa.me/94717935537?text=${encodeURIComponent(waMsg)}" target="_blank" rel="noopener" class="btn btn-primary" id="refRequestBtn" style="width:100%;justify-content:center;">📧💬 Send Request</a>
        `;
        document.getElementById('refRequestBtn')?.addEventListener('click', async () => {
          await updateDoc(doc(db, 'users', currentUser.uid), { referralRequestStatus: 'requested', referralRequestedAt: serverTimestamp() });
          await sendReferralRequestEmail(currentUser.displayName || '', currentUser.email);
          closeReferralModal();
          showReferralPopup('Request sent! We\'ll get back to you within a day or two. 🎁');
        });
      }
    } catch (err) {
      body.innerHTML = '<p style="color:var(--pink);font-size:14px;">Could not load referral info.</p>';
    }
  }

  document.getElementById('referralsBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    referralModal.style.display = 'flex';
    renderReferralModal();
  });

  /* ---------------- Orders ---------------- */
  function daysRemaining(order) {
    if (!order.createdAt || !order.createdAt.toDate) return order.days;
    const created = order.createdAt.toDate();
    const deadline = new Date(created.getTime() + order.days * 24 * 60 * 60 * 1000);
    const diff = Math.ceil((deadline - new Date()) / (24 * 60 * 60 * 1000));
    return Math.max(diff, 0);
  }

  let usdtRateLKR = null;
  async function getUsdtRate() {
    if (usdtRateLKR) return usdtRateLKR;
    try {
      const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=lkr');
      const data = await res.json();
      usdtRateLKR = data.tether.lkr;
    } catch (e) { usdtRateLKR = null; }
    return usdtRateLKR;
  }

  function updateOrderBulkBar() {
    const checked = document.querySelectorAll('.order-bulk-check:checked');
    const bar = document.getElementById('orderBulkBar');
    if (!bar) return;
    bar.style.display = checked.length ? 'flex' : 'none';
    document.getElementById('orderBulkCount').textContent = `${checked.length} order${checked.length === 1 ? '' : 's'} selected`;
  }
  document.getElementById('bulkArchiveBtn')?.addEventListener('click', async () => {
    const ids = Array.from(document.querySelectorAll('.order-bulk-check:checked')).map(cb => cb.dataset.id);
    if (!ids.length || !confirm(`Archive ${ids.length} selected order(s)?`)) return;
    await Promise.all(ids.map(id => updateDoc(doc(db, 'orders', id), { archived: true })));
    logAdminActivity('Bulk archived orders', `${ids.length} orders`);
    loadAdminOrders();
  });
  document.getElementById('bulkMarkReadyBtn')?.addEventListener('click', async () => {
    const ids = Array.from(document.querySelectorAll('.order-bulk-check:checked')).map(cb => cb.dataset.id);
    if (!ids.length) return;
    const link = prompt(`Same Google Drive link for all ${ids.length} selected orders:`);
    if (!link) return;
    await Promise.all(ids.map(id => updateDoc(doc(db, 'orders', id), { status: 'ready', driveLink: link.trim() })));
    logAdminActivity('Bulk marked ready', `${ids.length} orders`);
    loadAdminOrders();
  });

  function orderCardHtml(o, id, rate) {
    const remaining = daysRemaining(o);
    const pct = Math.min(100, Math.round(((o.days - remaining) / o.days) * 100));
    const pending = (o.totalAmount || 0) - (o.advancePayment || 0);
    const isReady = o.status === 'ready';
    const isPaid = pending <= 0 || o.paymentStatus === 'approved';
    const usdtDue = rate ? (pending / rate).toFixed(2) : null;

    let actionHtml = '';
    if (isReady && isPaid && o.driveLink) {
      actionHtml = `<a href="${o.driveLink}" target="_blank" rel="noopener" class="btn btn-primary">Open Drive Link</a>`;
    } else if (isReady && !isPaid) {
      if (o.paymentStatus === 'proof_submitted') {
        actionHtml = `<p style="color:var(--gold-text);font-size:13px;margin-top:8px;">⏳ Payment proof submitted — under review. Your download link will appear here once approved.</p>`;
      } else {
        actionHtml = `
          <div class="payment-panel" style="margin-top:14px;border-top:1px solid var(--line);padding-top:16px;">
            <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">Your work is ready! Please clear the pending amount to unlock your download link.</p>

            <div class="pay-method">
              <div class="pay-method-head" style="color:var(--gold-text);">🟡 Binance Pay</div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Binance ID</span>1247653592</div>
                <button type="button" class="copy-btn" data-copy="1247653592">Copy</button>
              </div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Name</span>Adeesha Dasun</div>
                <button type="button" class="copy-btn" data-copy="Adeesha Dasun">Copy</button>
              </div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Amount Due</span>${usdtDue ? usdtDue + ' USDT' : 'rate unavailable, please contact us'}</div>
                ${usdtDue ? `<button type="button" class="copy-btn" data-copy="${usdtDue}">Copy</button>` : ''}
              </div>
            </div>

            <div class="pay-method">
              <div class="pay-method-head" style="color:var(--blue);">🏦 National Savings Bank</div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Account Number</span>3000 760 955 94</div>
                <button type="button" class="copy-btn" data-copy="300076095594">Copy</button>
              </div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Account Name</span>Mr P A D I Dabare</div>
                <button type="button" class="copy-btn" data-copy="Mr P A D I Dabare">Copy</button>
              </div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Branch</span>Uragasmanhandiya</div>
                <button type="button" class="copy-btn" data-copy="Uragasmanhandiya">Copy</button>
              </div>
            </div>

            <div class="pay-method">
              <div class="pay-method-head" style="color:var(--blue);">🏦 Bank of Ceylon</div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Account Number</span>71698183</div>
                <button type="button" class="copy-btn" data-copy="71698183">Copy</button>
              </div>
              <div class="pay-row">
                <div class="pay-row-text"><span class="pay-label">Account Name</span>P A D I Dabare</div>
                <button type="button" class="copy-btn" data-copy="P A D I Dabare">Copy</button>
              </div>
            </div>

            <label class="file-label" style="display:block;margin-bottom:10px;">📎 Upload payment proof (screenshot/photo)
              <input type="file" accept="image/*" class="proof-input" data-order-id="${id}" style="display:none;">
            </label>
            <img class="proof-preview" data-order-id="${id}" style="display:none;max-width:140px;border-radius:8px;border:1px solid var(--line);margin-bottom:10px;">
            <button type="button" class="btn btn-primary submit-proof-btn" data-order-id="${id}" style="width:100%;justify-content:center;">Submit Payment Proof</button>
            <p class="proof-msg" data-order-id="${id}" style="font-size:12.5px;margin-top:8px;"></p>
          </div>`;
      }
    }

    return `
      <div class="order-card">
        <div class="order-top">
          <div>
            <span class="order-title">${escapeHtml(o.title || 'Order')}</span>
            ${o.orderNumber ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px;">${o.orderNumber}</div>` : ''}
          </div>
          <span class="order-badge ${isReady && isPaid ? 'ready' : 'progress'}">${isReady && isPaid ? '✅ Ready' : isReady ? '💳 Payment Due' : 'In Progress'}</span>
        </div>
        ${!isReady ? `
          <div class="order-countdown"><b>${remaining}</b> day${remaining === 1 ? '' : 's'} remaining of ${o.days}</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
        ` : ''}
        <div class="payment-grid">
          <div><div class="p-label">Total</div><div class="p-val">Rs. ${(o.totalAmount || 0).toLocaleString()}</div></div>
          <div><div class="p-label">Advance</div><div class="p-val">Rs. ${(o.advancePayment || 0).toLocaleString()}</div></div>
          <div><div class="p-label">Pending</div><div class="p-val">Rs. ${pending.toLocaleString()}</div></div>
        </div>
        ${actionHtml}
        <button type="button" class="mini-btn print-receipt-btn" data-order='${JSON.stringify({ orderNumber: o.orderNumber, title: o.title, totalAmount: o.totalAmount, advancePayment: o.advancePayment, pending, days: o.days, status: o.status, customerEmail: o.customerEmail, customerName: currentUser ? (currentUser.displayName || '') : '' }).replace(/'/g, "&#39;")}' style="width:100%;justify-content:center;margin-top:10px;">🧾 Print Receipt</button>
        <button type="button" class="mini-btn pdf-invoice-btn" data-order='${JSON.stringify({ orderNumber: o.orderNumber, title: o.title, totalAmount: o.totalAmount, advancePayment: o.advancePayment, pending, days: o.days, status: o.status, customerEmail: o.customerEmail, customerName: currentUser ? (currentUser.displayName || '') : '' }).replace(/'/g, "&#39;")}' style="width:100%;justify-content:center;margin-top:8px;">⬇️ Download PDF Invoice</button>
      </div>`;
  }

  function downloadInvoicePdf(o) {
    if (!window.jspdf) { alert('PDF generator not loaded — please check your internet connection and try again.'); return; }
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(20);
    pdf.text('Creative Canvas Studio', 40, 50);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(120);
    pdf.text('Photography · Videography · Dronography · Editing', 40, 66);
    pdf.text('WhatsApp: +94 71 793 5537  ·  adeeshadasuniduwara@gmail.com', 40, 80);
    pdf.setDrawColor(220); pdf.line(40, 96, pageW - 40, 96);

    pdf.setTextColor(20); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(15);
    pdf.text('INVOICE' + (o.orderNumber ? ' — ' + o.orderNumber : ''), 40, 124);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(100);
    pdf.text(`Date: ${new Date().toLocaleDateString()}`, 40, 140);
    pdf.text(`Billed to: ${o.customerName || ''}${o.customerName ? ' · ' : ''}${o.customerEmail || ''}`, 40, 154);

    let y = 190;
    pdf.setFillColor(245, 245, 247); pdf.rect(40, y - 16, pageW - 80, 22, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(20);
    pdf.text('Description', 48, y);
    pdf.text('Amount (Rs.)', pageW - 130, y);
    y += 30;

    const rows = [
      ['Order: ' + (o.title || 'Order'), null],
      ['Timeline', `${o.days} days`],
      ['Status', o.status === 'ready' ? 'Ready' : 'In Progress'],
      ['Total Amount', (o.totalAmount || 0).toLocaleString()],
      ['Advance Paid', (o.advancePayment || 0).toLocaleString()],
    ];
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10.5); pdf.setTextColor(50);
    rows.forEach(([label, val]) => {
      pdf.text(label, 48, y);
      if (val !== null) pdf.text(String(val), pageW - 130, y);
      pdf.setDrawColor(235); pdf.line(40, y + 10, pageW - 40, y + 10);
      y += 26;
    });

    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13); pdf.setTextColor(20);
    pdf.text('Pending Balance', 48, y + 8);
    pdf.text('Rs. ' + o.pending.toLocaleString(), pageW - 145, y + 8);
    pdf.setDrawColor(20); pdf.setLineWidth(1.2); pdf.line(40, y - 2, pageW - 40, y - 2);

    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(150);
    pdf.text('Thank you for choosing Creative Canvas Studio!', 40, y + 40);

    pdf.save(`invoice-${o.orderNumber || 'order'}.pdf`);
  }

  function printReceipt(o) {
    const w = window.open('', '_blank');
    w.document.write(`
      <html><head><title>Receipt — ${o.orderNumber || o.title || 'Order'}</title>
      <style>
        body{font-family:Arial,sans-serif;padding:40px;color:#111;max-width:500px;margin:0 auto;}
        h1{font-size:20px;margin-bottom:4px;}
        .order-num{display:inline-block;background:#f2f2f2;border-radius:6px;padding:4px 10px;font-size:13px;font-weight:bold;margin-bottom:14px;}
        .muted{color:#777;font-size:13px;margin-bottom:6px;}
        table{width:100%;border-collapse:collapse;margin-top:20px;}
        td{padding:10px 0;border-bottom:1px solid #eee;font-size:14px;}
        td:last-child{text-align:right;font-weight:bold;}
        .total-row td{font-size:16px;border-top:2px solid #111;border-bottom:none;padding-top:14px;}
      </style></head>
      <body>
        <h1>Creative Canvas Studio</h1>
        ${o.orderNumber ? `<span class="order-num">Order ${o.orderNumber}</span>` : ''}
        <p class="muted">${o.customerName ? o.customerName + ' · ' : ''}${o.customerEmail || ''}</p>
        <p class="muted">${new Date().toLocaleDateString()}</p>
        <table>
          <tr><td>Order</td><td>${o.title || 'Order'}</td></tr>
          <tr><td>Timeline</td><td>${o.days} days</td></tr>
          <tr><td>Status</td><td>${o.status === 'ready' ? 'Ready' : 'In Progress'}</td></tr>
          <tr><td>Total Amount</td><td>Rs. ${(o.totalAmount || 0).toLocaleString()}</td></tr>
          <tr><td>Advance Paid</td><td>Rs. ${(o.advancePayment || 0).toLocaleString()}</td></tr>
          <tr class="total-row"><td>Pending Balance</td><td>Rs. ${o.pending.toLocaleString()}</td></tr>
        </table>
      </body></html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  }

  const pendingProofImages = {};
  function attachProofHandlers() {
    document.querySelectorAll('.print-receipt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        try { printReceipt(JSON.parse(btn.dataset.order.replace(/&#39;/g, "'"))); }
        catch (e) { console.error('Receipt error:', e); }
      });
    });
    document.querySelectorAll('.pdf-invoice-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        try { downloadInvoicePdf(JSON.parse(btn.dataset.order.replace(/&#39;/g, "'"))); }
        catch (e) { console.error('PDF error:', e); }
      });
    });
    document.querySelectorAll('.copy-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const text = btn.dataset.copy;
        try {
          await navigator.clipboard.writeText(text);
        } catch (e) {
          const ta = document.createElement('textarea');
          ta.value = text; document.body.appendChild(ta); ta.select();
          document.execCommand('copy'); document.body.removeChild(ta);
        }
        const original = btn.textContent;
        btn.textContent = 'Copied!';
        btn.classList.add('copied');
        setTimeout(() => { btn.textContent = original; btn.classList.remove('copied'); }, 1800);
      });
    });
    document.querySelectorAll('.proof-input').forEach(input => {
      input.addEventListener('change', async (e) => {
        const id = input.dataset.orderId;
        const file = e.target.files[0];
        if (!file) return;
        const dataUrl = await compressImageFile(file);
        pendingProofImages[id] = dataUrl;
        const preview = document.querySelector(`.proof-preview[data-order-id="${id}"]`);
        preview.src = dataUrl;
        preview.style.display = 'block';
      });
    });
    document.querySelectorAll('.submit-proof-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.orderId;
        const msg = document.querySelector(`.proof-msg[data-order-id="${id}"]`);
        if (!pendingProofImages[id]) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please upload a screenshot first.'; return; }
        msg.style.color = 'var(--muted)'; msg.textContent = 'Submitting…';
        try {
          await updateDoc(doc(db, 'orders', id), {
            paymentStatus: 'proof_submitted',
            paymentProof: pendingProofImages[id],
            paymentProofSubmittedAt: serverTimestamp()
          });
          notifyOwnerOfPayment(currentUser.email, currentUser.displayName || currentUser.email);
          msg.style.color = 'var(--blue)'; msg.textContent = 'Submitted! We will review shortly.';
          setTimeout(() => document.getElementById('myOrdersBtn').click(), 1200);
        } catch (err) {
          msg.style.color = 'var(--pink)'; msg.textContent = 'Could not submit. Please try again.';
        }
      });
    });
  }

  function sendOrderReadyEmail(email, title) {
    if (!email) return;
    createNotification('customer', email, `🎉 Your order "${title}" is ready! Check My Orders for the details.`);
    if (window.emailjs && window.EMAILJS_SERVICE_ID && window.EMAILJS_SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID"
        && window.EMAILJS_ORDER_READY_TEMPLATE_ID && window.EMAILJS_ORDER_READY_TEMPLATE_ID !== "YOUR_EMAILJS_ORDER_READY_TEMPLATE_ID") {
      window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_ORDER_READY_TEMPLATE_ID, {
        to_email: email, email: email, order_title: title
      }).catch((e) => console.error('Order-ready email failed:', e));
    }
  }

  function notifyOwnerOfPayment(email, username) {
    // Notifies the owner by email when a customer submits payment proof.
    // See FIREBASE-SETUP.md "Email Notifications" section for setup steps.
    if (window.emailjs && window.EMAILJS_SERVICE_ID && window.EMAILJS_SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID"
        && window.EMAILJS_PAYMENT_TEMPLATE_ID && window.EMAILJS_PAYMENT_TEMPLATE_ID !== "YOUR_EMAILJS_PAYMENT_TEMPLATE_ID") {
      window.emailjs.send(window.EMAILJS_SERVICE_ID, window.EMAILJS_PAYMENT_TEMPLATE_ID, {
        customer_email: email, customer_username: username
      }).catch(() => {});
    }
  }

  const myOrdersModal = document.getElementById('myOrdersModal');
  document.getElementById('myOrdersBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    const list = document.getElementById('myOrdersList');
    list.innerHTML = '<p style="color:var(--muted);font-size:14px;">Loading…</p>';
    myOrdersModal.style.display = 'flex';
    if (!currentUser || !firebaseReady) return;
    try {
      const rate = await getUsdtRate();
      const q = query(ordersCol, where('customerEmail', '==', currentUser.email.toLowerCase()));
      const snap = await getDocs(q);
      list.innerHTML = snap.empty
        ? emptyStateHtml('🧾', "No orders yet. Once we start your project, it will show up here.")
        : snap.docs.map(d => orderCardHtml(d.data(), d.id, rate)).join('');
      attachProofHandlers();
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:14px;">Could not load orders right now.</p>';
    }
  });
  document.getElementById('myOrdersClose')?.addEventListener('click', () => { myOrdersModal.style.display = 'none'; });
  myOrdersModal?.addEventListener('click', (e) => { if (e.target === myOrdersModal) myOrdersModal.style.display = 'none'; });

  /* ---------------- Admin Panel ---------------- */
  const adminModal = document.getElementById('adminModal');
  const adminMsg = document.getElementById('adminMsg');
  adminModal.addEventListener('click', resetAdminIdleTimer);
  adminModal.addEventListener('keydown', resetAdminIdleTimer);
  adminModal.addEventListener('input', resetAdminIdleTimer);

  async function loadAdminOrders(showArchived = false) {
    const list = document.getElementById('adminOrdersList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    const bulkBar = document.getElementById('orderBulkBar');
    if (bulkBar) bulkBar.style.display = 'none';
    try {
      const q = query(ordersCol, orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      const docs = snap.docs.filter(d => !!d.data().archived === showArchived);
      if (!docs.length) { list.innerHTML = `<p style="color:var(--muted);font-size:13px;">${showArchived ? 'No archived orders.' : 'No orders yet.'}</p>`; return; }
      list.innerHTML = '';
      docs.forEach(docSnap => {
        const o = docSnap.data();
        const pending = (o.totalAmount || 0) - (o.advancePayment || 0);
        const needsPayment = pending > 0 && o.paymentStatus !== 'approved';
        let paymentBadge = '';
        if (pending <= 0 || o.paymentStatus === 'approved') paymentBadge = '<span class="order-badge ready">Paid</span>';
        else if (o.paymentStatus === 'proof_submitted') paymentBadge = '<span class="order-badge progress" style="color:var(--gold-text);">Proof Submitted</span>';
        else paymentBadge = '<span class="order-badge progress">Unpaid</span>';

        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.dataset.search = ((o.customerEmail || '') + ' ' + (o.title || '') + ' ' + (o.orderNumber || '')).toLowerCase();
        const priority = o.priority || 'normal';
        const priorityBadge = priority !== 'normal' ? `<span class="order-badge priority-${priority}">${priority === 'urgent' ? '🔴 Urgent' : '🟡 Low'}</span>` : '';
        row.innerHTML = `
          <div class="info">
            ${!showArchived && currentUserIsOwner ? `<input type="checkbox" class="order-bulk-check" data-id="${docSnap.id}" style="margin-right:8px;accent-color:var(--pink);">` : ''}
            <b>${o.orderNumber ? `<span style="color:var(--gold-text);">${o.orderNumber}</span> — ` : ''}${escapeHtml(o.title || 'Order')} ${priorityBadge}</b>
            <span>${escapeHtml(o.customerEmail || '')} · ${o.days} days · Rs. ${(o.totalAmount||0).toLocaleString()} (Adv. Rs. ${(o.advancePayment||0).toLocaleString()}) ${paymentBadge}</span>
            ${o.adminNote ? `<span style="display:block;color:var(--gold-text);font-size:11.5px;margin-top:4px;">📝 ${escapeHtml(o.adminNote)}</span>` : ''}
          </div>
          <div class="actions">
            ${showArchived ? '' : (o.status === 'ready' ? '<span class="order-badge ready">Ready</span>' : `<button class="mini-btn" data-action="ready" data-id="${docSnap.id}" data-email="${escapeHtml(o.customerEmail||'')}" data-title="${escapeHtml(o.title||'Order')}">Mark Ready</button>`)}
            ${o.paymentProof ? `<button class="mini-btn" data-action="view-proof" data-id="${docSnap.id}">View Proof</button>` : ''}
            ${!showArchived && currentUserIsOwner && needsPayment && o.paymentStatus === 'proof_submitted' ? `<button class="mini-btn" data-action="approve" data-id="${docSnap.id}">Approve Payment</button>` : ''}
            ${!showArchived && currentUserIsAdmin ? `<button class="mini-btn" data-action="edit" data-id="${docSnap.id}" data-days="${o.days}" data-total="${o.totalAmount||0}" data-advance="${o.advancePayment||0}" data-eventdate="${o.eventDate||''}" data-title="${escapeHtml(o.title||'')}">Edit</button>` : ''}
            ${!showArchived && currentUserIsAdmin ? `<button class="mini-btn" data-action="priority" data-id="${docSnap.id}" data-priority="${priority}">Priority</button>` : ''}
            ${!showArchived && currentUserIsAdmin ? `<button class="mini-btn" data-action="note" data-id="${docSnap.id}" data-note="${escapeHtml(o.adminNote || '')}">Note</button>` : ''}
            ${!showArchived && currentUserIsOwner ? `<button class="mini-btn danger" data-action="delete" data-id="${docSnap.id}">Archive</button>` : ''}
            ${showArchived && currentUserIsOwner ? `<button class="mini-btn" data-action="restore" data-id="${docSnap.id}">Restore</button>` : ''}
            ${showArchived && currentUserIsOwner ? `<button class="mini-btn danger" data-action="delete-forever" data-id="${docSnap.id}">Delete Permanently</button>` : ''}
          </div>`;
        list.appendChild(row);
        if (o.paymentProof) row.dataset.proof = o.paymentProof;
      });
      list.querySelectorAll('.order-bulk-check').forEach(cb => {
        cb.addEventListener('change', updateOrderBulkBar);
      });
      list.querySelectorAll('[data-action="priority"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cycle = { normal: 'urgent', urgent: 'low', low: 'normal' };
          const next = cycle[btn.dataset.priority] || 'normal';
          await updateDoc(doc(db, 'orders', btn.dataset.id), { priority: next });
          loadAdminOrders(showArchived);
        });
      });
      list.querySelectorAll('[data-action="note"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const note = prompt('Internal note (only admins see this):', btn.dataset.note || '');
          if (note === null) return;
          await updateDoc(doc(db, 'orders', btn.dataset.id), { adminNote: note.trim() });
          loadAdminOrders(showArchived);
        });
      });
      list.querySelectorAll('[data-action="ready"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const link = prompt('Paste the Google Drive link for this order:');
          if (!link) return;
          await updateDoc(doc(db, 'orders', btn.dataset.id), { status: 'ready', driveLink: link.trim() });
          logAdminActivity('Marked order ready', btn.dataset.title || '');
          sendOrderReadyEmail(btn.dataset.email, btn.dataset.title);
          loadAdminOrders();
        });
      });
      list.querySelectorAll('[data-action="edit"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const days = prompt('Days to complete:', btn.dataset.days);
          if (days === null) return;
          const total = prompt('Total amount (Rs.):', btn.dataset.total);
          if (total === null) return;
          const advance = prompt('Advance paid (Rs.):', btn.dataset.advance);
          if (advance === null) return;
          const eventDate = prompt('Event date (YYYY-MM-DD), leave blank if none:', btn.dataset.eventdate || '');
          if (eventDate === null) return;
          await updateDoc(doc(db, 'orders', btn.dataset.id), {
            days: parseInt(days) || 1,
            totalAmount: parseFloat(total) || 0,
            advancePayment: parseFloat(advance) || 0,
            eventDate: eventDate.trim() || null
          });
          if (eventDate.trim()) {
            try {
              await setDoc(doc(db, 'publicCalendar', eventDate.trim()), { booked: true, title: btn.dataset.title || '' });
              renderYearCalendar();
            } catch (calErr) { console.error('Calendar save failed:', calErr); }
          }
          loadAdminOrders();
        });
      });
      list.querySelectorAll('[data-action="approve"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Approve this payment? The customer will immediately get their Drive link.')) return;
          await updateDoc(doc(db, 'orders', btn.dataset.id), { paymentStatus: 'approved' });
          try {
            const oSnap = await getDoc(doc(db, 'orders', btn.dataset.id));
            if (oSnap.exists() && oSnap.data().customerEmail) {
              createNotification('customer', oSnap.data().customerEmail, `✅ Your payment for "${oSnap.data().title || 'your order'}" was approved!`);
            }
          } catch (e) { /* non-critical */ }
          logAdminActivity('Approved payment', btn.dataset.id);
          loadAdminOrders();
        });
      });
      list.querySelectorAll('[data-action="view-proof"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const row = btn.closest('.admin-order-row');
          openImageLightbox(row.dataset.proof, false);
        });
      });
      list.querySelectorAll('[data-action="delete"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Archive this order? It will be hidden but never permanently lost — you can restore it anytime from Archived Orders.')) return;
          await updateDoc(doc(db, 'orders', btn.dataset.id), { archived: true, archivedAt: serverTimestamp() });
          logAdminActivity('Archived order', btn.dataset.id);
          loadAdminOrders();
        });
      });
      list.querySelectorAll('[data-action="restore"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          await updateDoc(doc(db, 'orders', btn.dataset.id), { archived: false, archivedAt: null });
          loadAdminOrders(true);
        });
      });
      list.querySelectorAll('[data-action="delete-forever"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Permanently delete this order? This cannot be undone.')) return;
          await deleteDoc(doc(db, 'orders', btn.dataset.id));
          logAdminActivity('Permanently deleted order', btn.dataset.id);
          loadAdminOrders(true);
        });
      });
      compactifyRowActions('adminOrdersList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load orders.</p>';
    }
  }

  async function sha256Hex(text) {
    const enc = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function isAdminCodeUnlockedToday() {
    return localStorage.getItem('ccs-admin-code-date') === getSLDateString();
  }
  function markAdminCodeUnlocked() {
    localStorage.setItem('ccs-admin-code-date', getSLDateString());
  }

  async function requireAdminCode(onSuccess) {
    if (isAdminCodeUnlockedToday()) { onSuccess(); return; }
    const modal = document.getElementById('adminCodeModal');
    const msg = document.getElementById('adminCodeMsg');
    const desc = document.getElementById('adminCodeDesc');
    const input = document.getElementById('adminCodeInput');
    msg.textContent = ''; input.value = '';
    let codeDoc;
    try { codeDoc = await getDoc(doc(db, 'meta', 'adminAccess')); } catch (e) { console.error('Admin code read failed:', e); codeDoc = null; }
    const hasCode = !!(codeDoc && codeDoc.exists() && codeDoc.data().codeHash);
    if (!hasCode && currentUserIsOwner) {
      desc.textContent = "No admin code is set yet. As the owner, create one now — you'll need to share it with any admins you add.";
    } else if (!hasCode) {
      alert("The owner hasn't set up an admin access code yet. Please ask them to open Admin Panel first.");
      return;
    } else {
      desc.textContent = 'Enter the secret admin code to continue.';
    }
    modal.style.display = 'flex';
    input.focus();

    document.getElementById('adminCodeSubmit').onclick = async () => {
      const entered = input.value.trim();
      if (!entered) { msg.textContent = 'Please enter a code.'; return; }
      if (!hasCode) {
        if (entered.length < 4) { msg.textContent = 'Please choose a code at least 4 characters long.'; return; }
        try {
          const hash = await sha256Hex(entered);
          await setDoc(doc(db, 'meta', 'adminAccess'), { codeHash: hash, updatedAt: serverTimestamp() });
          markAdminCodeUnlocked();
          modal.style.display = 'none';
          onSuccess();
        } catch (e) {
          console.error('Admin code save failed:', e);
          msg.textContent = 'Could not save the code (' + (e.code || e.message) + '). Your Firestore Rules likely need to be re-published — see FIREBASE-SETUP.md.';
        }
        return;
      }
      try {
        const hash = await sha256Hex(entered);
        if (hash === codeDoc.data().codeHash) {
          markAdminCodeUnlocked();
          modal.style.display = 'none';
          onSuccess();
        } else {
          msg.textContent = 'Incorrect code.';
        }
      } catch (e) {
        console.error('Admin code verify failed:', e);
        msg.textContent = 'Something went wrong (' + (e.code || e.message) + '). Please try again.';
      }
    };
  }
  document.getElementById('adminCodeCancel')?.addEventListener('click', () => { document.getElementById('adminCodeModal').style.display = 'none'; });

  document.getElementById('changeAdminCodeBtn')?.addEventListener('click', async () => {
    if (!currentUserIsOwner) return;
    const newCode = prompt('Enter a new secret admin access code (min 4 characters):');
    if (!newCode || newCode.trim().length < 4) { if (newCode !== null) alert('Code must be at least 4 characters.'); return; }
    try {
      const hash = await sha256Hex(newCode.trim());
      await setDoc(doc(db, 'meta', 'adminAccess'), { codeHash: hash, updatedAt: serverTimestamp() });
      markAdminCodeUnlocked();
      alert('Admin code updated! Share the new code with your admins — they\'ll need it next time they open Admin Panel.');
    } catch (e) { alert('Could not update the code.'); }
  });

  document.getElementById('adminBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    requireAdminCode(openAdminPanelContent);
  });

  const DEFAULT_ADMIN_TABS = ['adminTabOrders', 'adminTabCustomers', 'adminTabProducts', 'adminTabBookings', 'adminTabWaitlist'];
  function openAdminPanelContent() {
    adminModal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    document.getElementById('adminOrderForm').style.display = currentUserIsAdmin ? 'grid' : 'none';
    // Owner always sees every tab. A regular admin sees their custom-assigned tabs if the
    // owner has set any via "Admin Access", otherwise falls back to the original default set.
    const allowedTabs = currentUserIsOwner
      ? adminTabs
      : (currentAdminPermissions && currentAdminPermissions.length ? currentAdminPermissions : DEFAULT_ADMIN_TABS);
    adminTabs.forEach(t => {
      const el = document.getElementById(t);
      if (!el) return;
      const visible = t === 'adminTabPermissions' ? currentUserIsOwner : allowedTabs.includes(t);
      el.style.display = visible ? 'inline-block' : 'none';
    });
    document.getElementById('toggleArchivedBtn').style.display = currentUserIsOwner ? 'inline-block' : 'none';
    document.getElementById('exportBackupBtn').style.display = currentUserIsOwner ? 'inline-block' : 'none';
    if (currentUserIsOwner) populatePermissionsAdminSelect();
    resetAdminIdleTimer();
    // If the current tab isn't in the allowed set (e.g. permissions changed), fall back to Orders
    const activeTab = adminTabs.find(t => document.getElementById(t)?.classList.contains('active'));
    if (activeTab && !allowedTabs.includes(activeTab)) switchAdminTab('adminTabOrders');
    loadAdminOrders();
    loadAdminStats();
  }

  let incomeChartInstance = null;
  let cachedMonthlyIncome = {}; // 'YYYY-M' -> Rs., cached so changing the chart period doesn't need a re-fetch
  async function loadAdminStats() {
    try {
      const snap = await getDocs(ordersCol);
      let totalIncome = 0, monthOrders = 0, pending = 0;
      const now = new Date();
      const monthlyIncome = {}; // 'YYYY-M' -> Rs.
      snap.forEach(d => {
        const o = d.data();
        if (o.archived) return;
        const total = o.totalAmount || 0;
        const advance = o.advancePayment || 0;
        const orderPending = total - advance;
        const earned = (orderPending <= 0 || o.paymentStatus === 'approved') ? total : advance;
        totalIncome += earned;
        if (orderPending > 0 && o.paymentStatus !== 'approved') pending += orderPending;
        if (o.createdAt && o.createdAt.toDate) {
          const cd = o.createdAt.toDate();
          if (cd.getMonth() === now.getMonth() && cd.getFullYear() === now.getFullYear()) monthOrders++;
          const key = cd.getFullYear() + '-' + cd.getMonth();
          monthlyIncome[key] = (monthlyIncome[key] || 0) + earned;
        }
      });
      document.getElementById('statTotalIncome').textContent = totalIncome.toLocaleString();
      document.getElementById('statMonthOrders').textContent = monthOrders;
      document.getElementById('statPending').textContent = pending.toLocaleString();

      cachedMonthlyIncome = monthlyIncome;
      renderIncomeChartForPeriod(document.getElementById('incomePeriodSelect')?.value || '6');
      loadPopularPackages();
      document.getElementById('adminInsightsBox').style.display = 'block';
    } catch (err) {
      console.error('Stats load failed:', err);
    }
  }

  const monthNamesShort = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function renderIncomeChartForPeriod(periodValue) {
    const now = new Date();
    let labels = [], values = [], titleSuffix = '';
    if (periodValue === 'custom') {
      const fromVal = document.getElementById('incomeRangeFrom')?.value;
      const toVal = document.getElementById('incomeRangeTo')?.value;
      if (!fromVal || !toVal) return; // wait for the user to pick both dates
      const [fy, fm] = fromVal.split('-').map(Number);
      const [ty, tm] = toVal.split('-').map(Number);
      let cursor = new Date(fy, fm - 1, 1);
      const end = new Date(ty, tm - 1, 1);
      while (cursor <= end) {
        labels.push(monthNamesShort[cursor.getMonth()] + ' ' + String(cursor.getFullYear()).slice(2));
        values.push(cachedMonthlyIncome[cursor.getFullYear() + '-' + cursor.getMonth()] || 0);
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      }
      titleSuffix = `${monthNamesShort[fm - 1]} ${fy} – ${monthNamesShort[tm - 1]} ${ty}`;
    } else {
      const n = parseInt(periodValue, 10) || 6;
      for (let i = n - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(monthNamesShort[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2));
        values.push(cachedMonthlyIncome[d.getFullYear() + '-' + d.getMonth()] || 0);
      }
      titleSuffix = `Last ${n} Months`;
    }
    document.getElementById('incomeChartTitle').textContent = 'Income — ' + titleSuffix;
    renderIncomeChart(labels, values);
  }
  document.getElementById('incomePeriodSelect')?.addEventListener('change', (e) => {
    const isCustom = e.target.value === 'custom';
    document.getElementById('incomeCustomRangeWrap').style.display = isCustom ? 'inline-flex' : 'none';
    if (!isCustom) renderIncomeChartForPeriod(e.target.value);
  });
  document.getElementById('incomeRangeApplyBtn')?.addEventListener('click', () => renderIncomeChartForPeriod('custom'));

  function renderIncomeChart(labels, values) {
    if (!window.Chart) return;
    const ctx = document.getElementById('incomeChart');
    if (!ctx) return;
    if (incomeChartInstance) incomeChartInstance.destroy();
    const cardBg = getComputedStyle(document.documentElement).getPropertyValue('--card').trim();
    const lineColor = getComputedStyle(document.documentElement).getPropertyValue('--line').trim();
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
    const mutedColor = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
    incomeChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Income (Rs.)',
          data: values,
          backgroundColor: 'rgba(255,61,119,0.55)',
          hoverBackgroundColor: 'rgba(255,61,119,0.85)',
          borderRadius: 6,
          maxBarThickness: 40
        }]
      },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            display: true, position: 'top', align: 'end',
            labels: { color: mutedColor, boxWidth: 12, boxHeight: 12, usePointStyle: true, pointStyle: 'circle', font: { size: 11.5 } }
          },
          tooltip: {
            backgroundColor: cardBg || '#131318', titleColor: textColor || '#fff', bodyColor: textColor || '#fff',
            borderColor: lineColor || '#232329', borderWidth: 1, padding: 10, cornerRadius: 10, displayColors: false,
            callbacks: { label: (item) => `Rs. ${item.parsed.y.toLocaleString()}` }
          }
        },
        scales: {
          y: { beginAtZero: true, ticks: { color: mutedColor, callback: (v) => 'Rs. ' + Number(v).toLocaleString() }, grid: { color: lineColor || 'rgba(255,255,255,0.06)' } },
          x: { ticks: { color: mutedColor }, grid: { display: false } }
        }
      }
    });
  }

  async function loadPopularPackages() {
    const box = document.getElementById('popularPackagesList');
    if (!box) return;
    try {
      const snap = await getDocs(bookingRequestsCol);
      const counts = {};
      snap.forEach(d => {
        const items = d.data().items || [];
        items.forEach(i => { counts[i.name] = (counts[i.name] || 0) + (i.qty || 1); });
      });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (!sorted.length) { box.innerHTML = '<p style="color:var(--muted);font-size:13px;">No package requests recorded yet.</p>'; return; }
      const maxCount = sorted[0][1];
      box.innerHTML = sorted.map(([name, count]) => `
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:12.5px;flex:0 0 140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(name)}</span>
          <div style="flex:1;background:var(--bg-alt);border-radius:100px;height:8px;overflow:hidden;">
            <div style="width:${(count / maxCount) * 100}%;height:100%;background:var(--grad);"></div>
          </div>
          <span style="font-size:12px;color:var(--muted);flex-shrink:0;">${count}×</span>
        </div>`).join('');
    } catch (err) {
      box.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load package stats.</p>';
    }
  }

  document.getElementById('toggleInsightsBtn')?.addEventListener('click', (e) => {
    const body = document.getElementById('insightsBody');
    const isHidden = body.style.display === 'none';
    body.style.display = isHidden ? 'block' : 'none';
    e.target.textContent = isHidden ? 'Hide' : 'Show';
  });

  document.getElementById('exportBackupBtn')?.addEventListener('click', async (e) => {
    const btn = e.target;
    const original = btn.textContent;
    btn.textContent = 'Exporting…';
    try {
      const collectionsToBackup = ['orders', 'users', 'reviews', 'bookingRequests', 'products'];
      const backup = { exportedAt: new Date().toISOString() };
      for (const name of collectionsToBackup) {
        const snap = await getDocs(collection(db, name));
        backup[name] = snap.docs.map(d => {
          const data = d.data();
          Object.keys(data).forEach(k => {
            if (data[k] && typeof data[k].toDate === 'function') data[k] = data[k].toDate().toISOString();
          });
          return { id: d.id, ...data };
        });
      }
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `creative-canvas-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
      btn.textContent = 'Downloaded!';
    } catch (err) {
      console.error('Backup export failed:', err);
      btn.textContent = 'Failed — retry';
    }
    setTimeout(() => { btn.textContent = original; }, 2500);
  });

  document.getElementById('adminModalClose')?.addEventListener('click', () => { adminModal.style.display = 'none'; document.body.style.overflow = ''; });
  adminModal?.addEventListener('click', (e) => { if (e.target === adminModal) { adminModal.style.display = 'none'; document.body.style.overflow = ''; } });

  document.getElementById('toggleArchivedBtn')?.addEventListener('click', (e) => {
    const btn = e.target;
    const showing = btn.dataset.showing === 'archived';
    btn.dataset.showing = showing ? 'active' : 'archived';
    btn.textContent = showing ? '📦 Archived Orders' : '⬅ Back to Active Orders';
    loadAdminOrders(!showing);
  });

  document.getElementById('orderSearchInput')?.addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#adminOrdersList .admin-order-row').forEach(row => {
      row.style.display = !term || (row.dataset.search || '').includes(term) ? 'flex' : 'none';
    });
  });
  document.getElementById('customerSearchInput')?.addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#adminCustomersList .admin-order-row').forEach(row => {
      row.style.display = !term || (row.dataset.search || '').includes(term) ? 'flex' : 'none';
    });
  });

  const adminTabs = ['adminTabOrders', 'adminTabCustomers', 'adminTabProducts', 'adminTabPortfolio', 'adminTabTeam', 'adminTabAdmins', 'adminTabPermissions', 'adminTabReferrals', 'adminTabWallets', 'adminTabBookings', 'adminTabWaitlist', 'adminTabActivity', 'adminTabChatInsights'];
  const adminViews = { adminTabOrders: 'adminOrdersView', adminTabCustomers: 'adminCustomersView', adminTabProducts: 'adminProductsView', adminTabPortfolio: 'adminPortfolioView', adminTabTeam: 'adminTeamView', adminTabAdmins: 'adminAdminsView', adminTabPermissions: 'adminPermissionsView', adminTabReferrals: 'adminReferralsView', adminTabWallets: 'adminWalletsView', adminTabBookings: 'adminBookingsView', adminTabWaitlist: 'adminWaitlistView', adminTabActivity: 'adminActivityView', adminTabChatInsights: 'adminChatInsightsView' };
  const adminTabLabels = {
    adminTabOrders: 'Orders', adminTabCustomers: 'Customers', adminTabProducts: 'Packages',
    adminTabPortfolio: 'Portfolio', adminTabTeam: 'Team', adminTabAdmins: 'Admins', adminTabPermissions: 'Admin Access',
    adminTabReferrals: 'Referrals', adminTabWallets: 'Wallets', adminTabBookings: 'Booking Requests',
    adminTabWaitlist: 'Waitlist', adminTabActivity: 'Activity Log', adminTabChatInsights: 'Chat Insights'
  };
  function switchAdminTab(activeTabId) {
    adminTabs.forEach(t => document.getElementById(t).classList.toggle('active', t === activeTabId));
    Object.values(adminViews).forEach(v => document.getElementById(v).style.display = 'none');
    document.getElementById(adminViews[activeTabId]).style.display = 'block';
    const label = adminTabLabels[activeTabId] || 'Orders';
    document.getElementById('adminBreadcrumb').innerHTML = `Admin Panel <span style="opacity:0.5;">›</span> ${label}`;
    document.getElementById('adminPanelTitle').textContent = `Admin — ${label}`;
  }
  document.getElementById('adminTabOrders')?.addEventListener('click', () => switchAdminTab('adminTabOrders'));
  document.getElementById('adminTabCustomers')?.addEventListener('click', () => { switchAdminTab('adminTabCustomers'); loadAdminCustomers(); });
  document.getElementById('adminTabProducts')?.addEventListener('click', () => {
    if (!currentUserIsAdmin) return;
    switchAdminTab('adminTabProducts');
    loadAdminProducts();
  });
  document.getElementById('adminTabPortfolio')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabPortfolio');
    loadAdminPortfolio();
  });
  document.getElementById('adminTabTeam')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabTeam');
    loadAdminTeam();
  });
  document.getElementById('adminTabAdmins')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabAdmins');
    loadAdminAdmins();
  });
  document.getElementById('adminTabPermissions')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabPermissions');
    populatePermissionsAdminSelect();
  });
  document.getElementById('adminTabReferrals')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabReferrals');
    loadAdminReferrals();
  });
  document.getElementById('adminTabWallets')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabWallets');
  });
  document.getElementById('adminTabBookings')?.addEventListener('click', () => {
    switchAdminTab('adminTabBookings');
    loadAdminBookings();
  });
  document.getElementById('adminTabWaitlist')?.addEventListener('click', () => {
    switchAdminTab('adminTabWaitlist');
    loadAdminWaitlist();
  });
  document.getElementById('adminTabActivity')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabActivity');
    loadAdminActivity();
  });
  document.getElementById('adminTabChatInsights')?.addEventListener('click', () => {
    if (!currentUserIsOwner) return;
    switchAdminTab('adminTabChatInsights');
    loadChatInsights();
  });
  async function loadChatInsights() {
    try {
      const snap = await getDocs(query(collection(db, 'chatLogs'), orderBy('createdAt', 'desc')));
      let total = 0, matched = 0, fallback = 0;
      const topicCounts = {};
      const unanswered = [];
      snap.forEach(d => {
        const c = d.data();
        total++;
        if (c.matched) { matched++; topicCounts[c.matchedKey || 'general'] = (topicCounts[c.matchedKey || 'general'] || 0) + 1; }
        else { fallback++; if (unanswered.length < 15) unanswered.push(c.text); }
      });
      document.getElementById('chatStatTotal').textContent = total;
      document.getElementById('chatStatMatched').textContent = matched;
      document.getElementById('chatStatFallback').textContent = fallback;
      const sortedTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const topicsBox = document.getElementById('chatTopTopics');
      if (!sortedTopics.length) { topicsBox.innerHTML = '<p style="color:var(--muted);font-size:13px;">No questions logged yet.</p>'; }
      else {
        const maxCount = sortedTopics[0][1];
        topicsBox.innerHTML = sortedTopics.map(([topic, count]) => `
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:12.5px;flex:0 0 110px;text-transform:capitalize;">${escapeHtml(topic)}</span>
            <div style="flex:1;background:var(--bg-alt);border-radius:100px;height:8px;overflow:hidden;">
              <div style="width:${(count / maxCount) * 100}%;height:100%;background:var(--grad);"></div>
            </div>
            <span style="font-size:12px;color:var(--muted);flex-shrink:0;">${count}</span>
          </div>`).join('');
      }
      const unansweredBox = document.getElementById('chatUnansweredList');
      unansweredBox.innerHTML = unanswered.length
        ? unanswered.map(t => `<div class="admin-order-row"><div class="info"><span>${escapeHtml(t)}</span></div></div>`).join('')
        : '<p style="color:var(--muted);font-size:13px;">Nothing unanswered recently — nice!</p>';
    } catch (err) {
      console.error('Chat insights load failed:', err);
    }
  }
  async function loadAdminWaitlist() {
    const list = document.getElementById('adminWaitlistList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const snap = await getDocs(query(waitlistCol, orderBy('date', 'asc')));
      list.innerHTML = snap.empty ? '<p style="color:var(--muted);font-size:13px;">No one on the waitlist.</p>' : '';
      snap.forEach(docSnap => {
        const w = docSnap.data();
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>📅 ${escapeHtml(w.date)} ${w.notified ? '<span class="order-badge ready">Notified</span>' : ''}</b>
            <span>${escapeHtml(w.customerName || w.customerEmail || 'Guest')}</span>
          </div>
          <div class="actions">
            <a class="mini-btn" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(w.customerEmail)}&su=${encodeURIComponent('Your requested date is available!')}" target="_blank" rel="noopener">Contact</a>
            ${!w.notified ? `<button class="mini-btn" data-action="confirm-waitlist" data-id="${docSnap.id}" data-date="${escapeHtml(w.date)}">Confirm & Add to Calendar</button>` : ''}
            <button class="mini-btn danger" data-action="delete-waitlist" data-id="${docSnap.id}">Delete</button>
          </div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('[data-action="confirm-waitlist"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const title = prompt('Booking title for the calendar:', 'Booking');
          if (title === null) return;
          try {
            await setDoc(doc(db, 'publicCalendar', btn.dataset.date), { booked: true, title: title.trim() || 'Booked' });
            await updateDoc(doc(db, 'waitlist', btn.dataset.id), { notified: true });
            logAdminActivity('Confirmed waitlist booking', btn.dataset.date);
            renderYearCalendar();
            loadAdminWaitlist();
          } catch (e) { alert('Could not confirm booking.'); }
        });
      });
      list.querySelectorAll('[data-action="delete-waitlist"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Remove this person from the waitlist?')) return;
          await deleteDoc(doc(db, 'waitlist', btn.dataset.id));
          loadAdminWaitlist();
        });
      });
      compactifyRowActions('adminWaitlistList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load waitlist.</p>';
    }
  }

  async function logAdminActivity(action, details) {
    if (!currentUser) return;
    try {
      await addDoc(activityLogCol, { adminEmail: currentUser.email, action, details: details || '', createdAt: serverTimestamp() });
    } catch (e) { /* non-critical */ }
  }

  async function loadAdminActivity() {
    const list = document.getElementById('adminActivityList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const snap = await getDocs(query(activityLogCol, orderBy('createdAt', 'desc')));
      list.innerHTML = snap.empty ? '<p style="color:var(--muted);font-size:13px;">No activity recorded yet.</p>' : '';
      snap.forEach(docSnap => {
        const a = docSnap.data();
        const when = a.createdAt && a.createdAt.toDate ? a.createdAt.toDate().toLocaleString() : '';
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${escapeHtml(a.action)}</b>
            <span>${escapeHtml(a.adminEmail)} · ${when}</span>
            ${a.details ? `<span>${escapeHtml(a.details)}</span>` : ''}
          </div>`;
        list.appendChild(row);
      });
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load activity log.</p>';
    }
  }

  async function loadAdminBookings() {
    const list = document.getElementById('adminBookingsList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const q = query(bookingRequestsCol, orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      if (snap.empty) { list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No booking requests yet.</p>'; return; }
      list.innerHTML = '';
      snap.forEach(docSnap => {
        const b = docSnap.data();
        const itemsText = (b.items || []).map(i => `${i.name} x${i.qty}`).join(', ');
        let advanceBadge = '';
        if (b.advanceChoice === 'now') {
          advanceBadge = b.advanceConfirmed
            ? '<span class="order-badge ready">Advance Confirmed</span>'
            : '<span class="order-badge progress" style="color:var(--gold-text);">Advance Proof Pending Review</span>';
          if (b.advanceProofOcrPassed === true) advanceBadge += ' <span class="order-badge ready" style="margin-left:4px;">✓ Account # Found</span>';
          else if (b.advanceProofOcrPassed === false) advanceBadge += ' <span class="order-badge progress" style="margin-left:4px;color:var(--pink);">⚠️ Account # Not Found</span>';
        } else if (b.advanceChoice === 'later') {
          advanceBadge = '<span class="order-badge progress">Wants to discuss advance</span>';
        }
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${escapeHtml(itemsText || 'Booking')} ${b.status === 'handled' ? '<span class="order-badge ready">Handled</span>' : '<span class="order-badge progress">New</span>'}</b>
            <span>${escapeHtml(b.customerEmail || 'Guest')} · Rs. ${(b.finalTotal || b.total || 0).toLocaleString()}${b.discountPercent ? ' (' + b.discountPercent + '% off)' : ''}</span>
            <span>📅 ${escapeHtml(b.eventDate || '')} ⏰ ${escapeHtml(b.eventTime || '')}</span>
            ${b.eventLocation ? `<span><a href="${b.eventLocation}" target="_blank" rel="noopener" style="color:var(--blue);">📍 View Location</a></span>` : ''}
            ${advanceBadge ? `<span>${advanceBadge}</span>` : ''}
          </div>
          <div class="actions">
            <button class="mini-btn" data-action="convert" data-id="${docSnap.id}" data-email="${escapeHtml(b.customerEmail || '')}" data-title="${escapeHtml(itemsText || 'Booking')}" data-total="${b.finalTotal || b.total || 0}" data-advance="${b.advanceChoice === 'now' && b.advanceConfirmed ? (b.finalTotal || b.total || 0) : 0}" data-eventdate="${b.eventDate || ''}">📦 Convert to Order</button>
            ${b.advanceProof ? `<button class="mini-btn" data-action="view-advance-proof" data-id="${docSnap.id}">View Advance Proof</button>` : ''}
            ${b.advanceChoice === 'now' && !b.advanceConfirmed ? `<button class="mini-btn" data-action="confirm-advance" data-id="${docSnap.id}">Mark Advance Received</button>` : ''}
            ${b.status !== 'handled' ? `<button class="mini-btn" data-action="handle" data-id="${docSnap.id}">Mark Handled</button>` : ''}
            <button class="mini-btn danger" data-action="delete-booking" data-id="${docSnap.id}">Delete</button>
          </div>`;
        list.appendChild(row);
        if (b.advanceProof) row.dataset.advanceProof = b.advanceProof;
        row.dataset.advanceProofIsPdf = b.advanceProofIsPdf ? '1' : '0';
      });
      list.querySelectorAll('[data-action="convert"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          switchAdminTab('adminTabOrders');
          document.getElementById('ordEmail').value = btn.dataset.email;
          document.getElementById('ordTitle').value = btn.dataset.title;
          document.getElementById('ordTotal').value = btn.dataset.total;
          document.getElementById('ordAdvance').value = btn.dataset.advance;
          document.getElementById('ordEventDate').value = btn.dataset.eventdate;
          document.getElementById('ordDays').focus();
          await updateDoc(doc(db, 'bookingRequests', btn.dataset.id), { status: 'handled' });
        });
      });
      list.querySelectorAll('[data-action="handle"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          await updateDoc(doc(db, 'bookingRequests', btn.dataset.id), { status: 'handled' });
          loadAdminBookings();
        });
      });
      list.querySelectorAll('[data-action="delete-booking"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this booking request? This cannot be undone.')) return;
          await deleteDoc(doc(db, 'bookingRequests', btn.dataset.id));
          loadAdminBookings();
        });
      });
      list.querySelectorAll('[data-action="confirm-advance"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          await updateDoc(doc(db, 'bookingRequests', btn.dataset.id), { advanceConfirmed: true });
          loadAdminBookings();
        });
      });
      list.querySelectorAll('[data-action="view-advance-proof"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const row = btn.closest('.admin-order-row');
          const isPdf = row.dataset.advanceProofIsPdf === '1';
          openImageLightbox(row.dataset.advanceProof, isPdf);
        });
      });
      compactifyRowActions('adminBookingsList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load booking requests.</p>';
    }
  }

  function genReferralCode(name) {
    const base = (name || 'FRIEND').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 6) || 'FRIEND';
    return base + Math.floor(1000 + Math.random() * 9000);
  }

  async function loadAdminReferrals() {
    const list = document.getElementById('adminReferralsList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const requestedSnap = await getDocs(query(usersCol, where('referralRequestStatus', '==', 'requested')));
      const activeSnap = await getDocs(query(usersCol, where('referralActive', '==', true)));
      const merged = {};
      requestedSnap.forEach(d => { merged[d.id] = { id: d.id, ...d.data() }; });
      activeSnap.forEach(d => { merged[d.id] = { id: d.id, ...d.data() }; });
      const rows = Object.values(merged);
      list.innerHTML = rows.length ? '' : '<p style="color:var(--muted);font-size:13px;">No referral requests yet.</p>';
      rows.forEach(u => {
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${escapeHtml(u.name || u.email)}</b>
            <span>${escapeHtml(u.email)} ${u.referralCode ? '· Code: ' + escapeHtml(u.referralCode) : ''}</span>
          </div>
          <div class="actions" style="align-items:center;">
            <label class="toggle-switch">
              <input type="checkbox" data-uid="${u.id}" data-email="${escapeHtml(u.email)}" data-name="${escapeHtml(u.name || '')}" data-code="${escapeHtml(u.referralCode || '')}" ${u.referralActive ? 'checked' : ''}>
              <span class="toggle-slider"></span>
            </label>
          </div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', async () => {
          const uid = cb.dataset.uid;
          if (cb.checked) {
            let code = cb.dataset.code;
            if (!code) code = genReferralCode(cb.dataset.name);
            await updateDoc(doc(db, 'users', uid), { referralActive: true, referralCode: code, referralRequestStatus: 'approved' });
            const link = `${window.location.origin}${window.location.pathname}?ref=${code}`;
            await sendReferralApprovedEmail(cb.dataset.email, cb.dataset.name, link);
          } else {
            await updateDoc(doc(db, 'users', uid), { referralActive: false });
          }
          loadAdminReferrals();
        });
      });
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load referrals.</p>';
    }
  }

  async function loadAdminAdmins() {
    const list = document.getElementById('adminAdminsList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const snap = await getDocs(collection(db, 'admins'));
      const rows = [`
        <div class="admin-order-row">
          <div class="info"><b>${escapeHtml(ADMIN_EMAIL)}</b><span>Owner — cannot be removed</span></div>
        </div>`];
      snap.forEach(d => {
        rows.push(`
          <div class="admin-order-row">
            <div class="info"><b>${escapeHtml(d.id)}</b><span>Admin</span></div>
            <div class="actions"><button class="mini-btn danger" data-action="remove-admin" data-email="${escapeHtml(d.id)}">Remove</button></div>
          </div>`);
      });
      list.innerHTML = rows.join('');
      list.querySelectorAll('[data-action="remove-admin"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm(`Remove ${btn.dataset.email} as admin?`)) return;
          await deleteDoc(doc(db, 'admins', btn.dataset.email));
          loadAdminAdmins();
        });
      });
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load admins.</p>';
    }
  }

  document.getElementById('addAdminForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('newAdminEmail').value.trim().toLowerCase();
    if (email === ADMIN_EMAIL) { alert('That email is already the owner.'); return; }
    try {
      await setDoc(doc(db, 'admins', email), { email, addedAt: serverTimestamp(), addedBy: ADMIN_EMAIL });
      e.target.reset();
      loadAdminAdmins();
      populatePermissionsAdminSelect();
    } catch (err) {
      alert('Could not add admin.');
    }
  });

  /* ---------------- Admin Access (per-admin tab permissions) ---------------- */
  const PERMISSION_ASSIGNABLE_TABS = adminTabs.filter(t => t !== 'adminTabPermissions');
  async function populatePermissionsAdminSelect() {
    const select = document.getElementById('permAdminSelect');
    if (!select) return;
    const current = select.value;
    try {
      const snap = await getDocs(collection(db, 'admins'));
      select.innerHTML = '<option value="">Select an admin…</option>' +
        snap.docs.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.id)}</option>`).join('');
      if (current) select.value = current;
    } catch (e) { /* non-critical */ }
  }
  function renderPermissionCheckboxes(currentPerms) {
    const grid = document.getElementById('permCheckboxGrid');
    const active = currentPerms && currentPerms.length ? currentPerms : DEFAULT_ADMIN_TABS;
    grid.innerHTML = PERMISSION_ASSIGNABLE_TABS.map(t => `
      <label class="perm-checkbox-item">
        <input type="checkbox" value="${t}" ${active.includes(t) ? 'checked' : ''}>
        ${escapeHtml(adminTabLabels[t] || t)}
      </label>`).join('');
  }
  document.getElementById('permAdminSelect')?.addEventListener('change', async (e) => {
    const email = e.target.value;
    const listWrap = document.getElementById('permCheckboxList');
    if (!email) { listWrap.style.display = 'none'; return; }
    listWrap.style.display = 'block';
    document.getElementById('permMsg').textContent = '';
    try {
      const snap = await getDoc(doc(db, 'admins', email));
      renderPermissionCheckboxes(snap.exists() ? snap.data().permissions : null);
    } catch (e2) { renderPermissionCheckboxes(null); }
  });
  document.getElementById('savePermissionsBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('permAdminSelect').value;
    const msg = document.getElementById('permMsg');
    if (!email) return;
    const selected = Array.from(document.querySelectorAll('#permCheckboxGrid input:checked')).map(cb => cb.value);
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'admins', email), { permissions: selected });
      msg.style.color = 'var(--blue)'; msg.textContent = `Saved — ${email} now has access to ${selected.length} section${selected.length === 1 ? '' : 's'}.`;
      logAdminActivity('Updated admin access', email);
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save. Check Firestore Rules are published.';
    }
  });

  /* ---------------- Products / Packages ---------------- */
  async function loadAdminProducts() {
    const list = document.getElementById('adminProductsList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const rate = await getUsdtRate();
      const snap = await getDocs(query(productsCol, orderBy('createdAt', 'desc')));
      list.innerHTML = snap.empty ? '<p style="color:var(--muted);font-size:13px;">No packages yet — add one above.</p>' : '';
      snap.forEach(docSnap => {
        const p = docSnap.data();
        const tiers = p.tiers && p.tiers.length ? p.tiers : (p.price ? [{ label: p.category || 'Price', price: p.price }] : []);
        const tiersText = tiers.map(t => {
          const usdVal = rate ? (t.price / rate) : null;
          return `${escapeHtml(t.label)}: Rs. ${t.price.toLocaleString()}${usdVal ? ` (≈$${usdVal.toFixed(2)})` : ''}`;
        }).join(' · ');
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${p.section ? `<span style="color:var(--pink);">${escapeHtml(p.section)}</span><br>` : ''}${escapeHtml(p.name || 'Package')}</b>
            <span>${tiersText || 'No price tiers set'}</span>
            ${p.description ? `<span>${escapeHtml(p.description)}</span>` : ''}
          </div>
          <div class="actions">
            <button class="mini-btn" data-action="edit-product" data-id="${docSnap.id}">Edit</button>
            <button class="mini-btn" data-action="change-image" data-id="${docSnap.id}">🖼️ Change Image</button>
            <button class="mini-btn" data-action="clone-product" data-id="${docSnap.id}">📋 Clone</button>
            <button class="mini-btn danger" data-action="delete-product" data-id="${docSnap.id}">Delete</button>
          </div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('[data-action="delete-product"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this package?')) return;
          await deleteDoc(doc(db, 'products', btn.dataset.id));
          loadAdminProducts();
          loadShopProducts();
        });
      });
      list.querySelectorAll('[data-action="clone-product"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            const srcSnap = await getDoc(doc(db, 'products', btn.dataset.id));
            if (!srcSnap.exists()) return;
            const data = srcSnap.data();
            await addDoc(productsCol, { ...data, name: (data.name || 'Package') + ' (Copy)', createdAt: serverTimestamp() });
            loadAdminProducts();
            loadShopProducts();
          } catch (e) { alert('Could not clone package.'); }
        });
      });
      list.querySelectorAll('[data-action="change-image"]').forEach(btn => {
        btn.addEventListener('click', () => openGalleryPicker(btn.dataset.id));
      });
      list.querySelectorAll('[data-action="edit-product"]').forEach(btn => {
        btn.addEventListener('click', () => openEditPackageModal(btn.dataset.id));
      });
      compactifyRowActions('adminProductsList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load packages.</p>';
    }
  }

  let selectedProductImage = null;
  let selectedTeamImage = null;

  function addTierRow(label = '', price = '', containerId = 'prodTiersList') {
    const list = document.getElementById(containerId);
    const row = document.createElement('div');
    row.className = 'tier-row';
    row.innerHTML = `
      <input type="text" class="tier-label" placeholder="Label (e.g. Photo)" value="${escapeHtml(label)}">
      <input type="number" class="tier-price" placeholder="Price (Rs.)" min="0" value="${price}">
      <button type="button" class="remove-tier-btn" aria-label="Remove tier">&times;</button>`;
    row.querySelector('.remove-tier-btn').addEventListener('click', () => row.remove());
    list.appendChild(row);
  }
  document.getElementById('addTierBtn')?.addEventListener('click', () => addTierRow());
  // Start the Add Package form with the three common tiers, ready to edit or remove
  addTierRow('Photo', '');
  addTierRow('Video', '');
  addTierRow('Full Combo', '');

  function collectTiers(containerId) {
    const rows = document.querySelectorAll(`#${containerId} .tier-row`);
    const tiers = [];
    rows.forEach(row => {
      const label = row.querySelector('.tier-label').value.trim();
      const price = parseFloat(row.querySelector('.tier-price').value);
      if (label && !isNaN(price)) tiers.push({ label, price });
    });
    return tiers;
  }

  let editPackageTargetId = null;
  async function openEditPackageModal(id) {
    const pSnap = await getDoc(doc(db, 'products', id));
    if (!pSnap.exists()) return;
    const p = pSnap.data();
    editPackageTargetId = id;
    document.getElementById('editProdSection').value = p.section || p.category || '';
    document.getElementById('editProdName').value = p.name || '';
    document.getElementById('editProdDesc').value = p.description || '';
    const tiersList = document.getElementById('editProdTiersList');
    tiersList.innerHTML = '';
    const tiers = p.tiers && p.tiers.length ? p.tiers : (p.price ? [{ label: p.category || 'Price', price: p.price }] : []);
    if (tiers.length) tiers.forEach(t => addTierRow(t.label, t.price, 'editProdTiersList'));
    else addTierRow('', '', 'editProdTiersList');
    document.getElementById('editPackageMsg').textContent = '';
    document.getElementById('editPackageModal').style.display = 'flex';
  }
  document.getElementById('editAddTierBtn')?.addEventListener('click', () => addTierRow('', '', 'editProdTiersList'));
  document.getElementById('editPackageClose')?.addEventListener('click', () => { document.getElementById('editPackageModal').style.display = 'none'; });
  document.getElementById('editPackageModal')?.addEventListener('click', (e) => { if (e.target.id === 'editPackageModal') e.target.style.display = 'none'; });

  document.getElementById('editPackageForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('editPackageMsg');
    const tiers = collectTiers('editProdTiersList');
    if (!tiers.length) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please add at least one price tier.'; return; }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'products', editPackageTargetId), {
        section: document.getElementById('editProdSection').value.trim(),
        name: document.getElementById('editProdName').value.trim(),
        description: document.getElementById('editProdDesc').value.trim(),
        tiers: tiers
      });
      msg.style.color = 'var(--blue)'; msg.textContent = 'Saved!';
      loadAdminProducts();
      loadShopProducts();
      setTimeout(() => { document.getElementById('editPackageModal').style.display = 'none'; }, 700);
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save changes.';
    }
  });

  document.getElementById('prodImageUpload')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const status = document.getElementById('prodImageStatus');
    status.textContent = 'Preparing…';
    try {
      const rawDataUrl = await compressImageFile(file, 1200, 0.92);
      status.textContent = '';
      openImageCropper(rawDataUrl, async (finalDataUrl) => {
        selectedProductImage = finalDataUrl;
        document.getElementById('prodImagePreview').src = finalDataUrl;
        document.getElementById('prodImagePreview').style.display = 'block';
        status.textContent = 'Ready to add';
        try { await addDoc(packageImagesCol, { image: finalDataUrl, createdAt: serverTimestamp() }); } catch (e2) { /* non-critical */ }
      });
    } catch (err) {
      status.textContent = 'Could not process image.';
    }
  });

  let changeImageTargetId = null;

  async function openGalleryPicker(targetId, mode = 'product') {
    changeImageTargetId = targetId || null;
    galleryPickerMode = mode;
    const modal = document.getElementById('galleryPickerModal');
    const grid = document.getElementById('galleryPickerGrid');
    grid.innerHTML = '<p style="color:var(--muted);font-size:13px;grid-column:1/-1;">Loading…</p>';
    modal.style.display = 'flex';
    try {
      const snap = await getDocs(query(packageImagesCol, orderBy('createdAt', 'desc')));
      if (snap.empty) { grid.innerHTML = '<p style="color:var(--muted);font-size:13px;grid-column:1/-1;">No images yet — upload one first.</p>'; return; }
      grid.innerHTML = '';
      snap.forEach(docSnap => {
        const img = document.createElement('img');
        img.src = docSnap.data().image;
        img.style.cssText = 'width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:10px;cursor:pointer;border:1px solid var(--line);';
        img.addEventListener('click', async () => {
          const collName = galleryPickerMode === 'team' ? 'team' : 'products';
          if (changeImageTargetId && galleryPickerMode === 'team') {
            modal.style.display = 'none';
            openImageCropper(docSnap.data().image, async (finalDataUrl) => {
              try {
                await updateDoc(doc(db, 'team', changeImageTargetId), { image: finalDataUrl });
                loadAdminTeam(); loadTeam();
              } catch (e) { alert('Could not update image.'); }
            });
          } else if (changeImageTargetId) {
            modal.style.display = 'none';
            openImageCropper(docSnap.data().image, async (finalDataUrl) => {
              try {
                await updateDoc(doc(db, collName, changeImageTargetId), { image: finalDataUrl });
                loadAdminProducts(); loadShopProducts();
              } catch (e) { alert('Could not update image.'); }
            });
          } else if (galleryPickerMode === 'team') {
            modal.style.display = 'none';
            openImageCropper(docSnap.data().image, (finalDataUrl) => {
              selectedTeamImage = finalDataUrl;
              document.getElementById('teamImagePreview').src = finalDataUrl;
              document.getElementById('teamImagePreview').style.display = 'block';
              document.getElementById('teamImageStatus').textContent = 'Ready to add';
            });
          } else {
            modal.style.display = 'none';
            openImageCropper(docSnap.data().image, (finalDataUrl) => {
              selectedProductImage = finalDataUrl;
              document.getElementById('prodImagePreview').src = finalDataUrl;
              document.getElementById('prodImagePreview').style.display = 'block';
              document.getElementById('prodImageStatus').textContent = 'Ready to add';
            });
          }
        });
        grid.appendChild(img);
      });
    } catch (err) {
      grid.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load gallery.</p>';
    }
  }
  let galleryPickerMode = 'product';
  document.getElementById('prodGalleryBtn')?.addEventListener('click', () => openGalleryPicker(null, 'product'));
  document.getElementById('teamGalleryBtn')?.addEventListener('click', () => openGalleryPicker(null, 'team'));
  document.getElementById('galleryPickerClose')?.addEventListener('click', () => { document.getElementById('galleryPickerModal').style.display = 'none'; });

  document.getElementById('galleryUploadNewInput')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';
    try {
      const rawDataUrl = await compressImageFile(file, 1200, 0.92);
      document.getElementById('galleryPickerModal').style.display = 'none';
      openImageCropper(rawDataUrl, async (finalDataUrl) => {
        // Always add the freshly-cropped image to the shared gallery, for reuse next time too
        try { await addDoc(packageImagesCol, { image: finalDataUrl, createdAt: serverTimestamp() }); } catch (e2) { /* non-critical */ }
        const targetCollection = galleryPickerMode === 'team' ? 'team' : 'products';
        if (changeImageTargetId) {
          try {
            await updateDoc(doc(db, targetCollection, changeImageTargetId), { image: finalDataUrl });
            if (galleryPickerMode === 'team') { loadAdminTeam(); loadTeam(); }
            else { loadAdminProducts(); loadShopProducts(); }
          } catch (err) { alert('Could not update image.'); }
        } else if (galleryPickerMode === 'team') {
          selectedTeamImage = finalDataUrl;
          document.getElementById('teamImagePreview').src = finalDataUrl;
          document.getElementById('teamImagePreview').style.display = 'block';
          document.getElementById('teamImageStatus').textContent = 'Ready to add';
        } else {
          selectedProductImage = finalDataUrl;
          document.getElementById('prodImagePreview').src = finalDataUrl;
          document.getElementById('prodImagePreview').style.display = 'block';
          document.getElementById('prodImageStatus').textContent = 'Ready to add';
        }
      });
    } catch (err) {
      alert('Could not process that image.');
    }
  });
  document.getElementById('galleryPickerModal')?.addEventListener('click', (e) => { if (e.target.id === 'galleryPickerModal') e.target.style.display = 'none'; });

  /* ---------------- Image Cropper (drag to position, slider to zoom, then crop to a clean square) ---------------- */
  let cropperNaturalW = 0, cropperNaturalH = 0, cropperBaseScale = 1, cropperZoomVal = 1;
  let cropperPanX = 0, cropperPanY = 0, cropperDragging = false, cropperStartX = 0, cropperStartY = 0, cropperOnConfirm = null;
  const CROPPER_VIEWPORT = 280;
  const CROPPER_OUTPUT = 600;

  function openImageCropper(srcDataUrl, onConfirm) {
    cropperOnConfirm = onConfirm;
    const img = document.getElementById('cropperImage');
    img.src = srcDataUrl;
    img.onload = () => {
      cropperNaturalW = img.naturalWidth;
      cropperNaturalH = img.naturalHeight;
      cropperBaseScale = CROPPER_VIEWPORT / Math.min(cropperNaturalW, cropperNaturalH);
      cropperZoomVal = 1;
      cropperPanX = 0; cropperPanY = 0;
      document.getElementById('cropperZoom').value = 100;
      paintCropperTransform();
    };
    document.getElementById('imageCropperModal').style.display = 'flex';
  }

  function paintCropperTransform() {
    const img = document.getElementById('cropperImage');
    const scale = cropperBaseScale * cropperZoomVal;
    const dispW = cropperNaturalW * scale, dispH = cropperNaturalH * scale;
    // Clamp panning so the image can never be dragged past its edge, leaving blank
    // background exposed in the crop circle (this was the cause of broken/empty crops).
    const maxPanX = Math.max(0, (dispW - CROPPER_VIEWPORT) / 2);
    const maxPanY = Math.max(0, (dispH - CROPPER_VIEWPORT) / 2);
    cropperPanX = Math.min(maxPanX, Math.max(-maxPanX, cropperPanX));
    cropperPanY = Math.min(maxPanY, Math.max(-maxPanY, cropperPanY));
    img.style.width = dispW + 'px';
    img.style.height = dispH + 'px';
    img.style.transform = `translate(-50%, -50%) translate(${cropperPanX}px, ${cropperPanY}px)`;
  }

  const cropperViewport = document.getElementById('cropperViewport');
  cropperViewport?.addEventListener('pointerdown', (e) => {
    cropperDragging = true;
    cropperViewport.style.cursor = 'grabbing';
    cropperStartX = e.clientX - cropperPanX;
    cropperStartY = e.clientY - cropperPanY;
    cropperViewport.setPointerCapture(e.pointerId);
  });
  cropperViewport?.addEventListener('pointermove', (e) => {
    if (!cropperDragging) return;
    cropperPanX = e.clientX - cropperStartX;
    cropperPanY = e.clientY - cropperStartY;
    paintCropperTransform();
  });
  cropperViewport?.addEventListener('pointerup', () => { cropperDragging = false; cropperViewport.style.cursor = 'grab'; });
  document.getElementById('cropperZoom')?.addEventListener('input', (e) => {
    cropperZoomVal = e.target.value / 100;
    paintCropperTransform();
  });
  document.getElementById('cropperCancel')?.addEventListener('click', () => { document.getElementById('imageCropperModal').style.display = 'none'; });

  document.getElementById('cropperConfirm')?.addEventListener('click', () => {
    const scale = cropperBaseScale * cropperZoomVal;
    const dispW = cropperNaturalW * scale, dispH = cropperNaturalH * scale;
    const imgLeft = (CROPPER_VIEWPORT / 2) - (dispW / 2) + cropperPanX;
    const imgTop = (CROPPER_VIEWPORT / 2) - (dispH / 2) + cropperPanY;
    const sourceX = Math.max(0, (-imgLeft / dispW) * cropperNaturalW);
    const sourceY = Math.max(0, (-imgTop / dispH) * cropperNaturalH);
    const sourceW = Math.min(cropperNaturalW - sourceX, (CROPPER_VIEWPORT / dispW) * cropperNaturalW);
    const sourceH = Math.min(cropperNaturalH - sourceY, (CROPPER_VIEWPORT / dispH) * cropperNaturalH);
    const canvas = document.createElement('canvas');
    canvas.width = CROPPER_OUTPUT; canvas.height = CROPPER_OUTPUT;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(document.getElementById('cropperImage'), sourceX, sourceY, sourceW, sourceH, 0, 0, CROPPER_OUTPUT, CROPPER_OUTPUT);
    const finalDataUrl = canvas.toDataURL('image/jpeg', 0.9);
    document.getElementById('imageCropperModal').style.display = 'none';
    if (cropperOnConfirm) cropperOnConfirm(finalDataUrl);
  });

  document.getElementById('teamImageUpload')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const status = document.getElementById('teamImageStatus');
    status.textContent = 'Preparing…';
    try {
      const rawDataUrl = await compressImageFile(file, 1200, 0.92);
      status.textContent = '';
      openImageCropper(rawDataUrl, async (finalDataUrl) => {
        selectedTeamImage = finalDataUrl;
        document.getElementById('teamImagePreview').src = finalDataUrl;
        document.getElementById('teamImagePreview').style.display = 'block';
        status.textContent = 'Ready to add';
        try { await addDoc(packageImagesCol, { image: finalDataUrl, createdAt: serverTimestamp() }); } catch (e2) { /* non-critical */ }
      });
    } catch (err) {
      status.textContent = 'Could not process image.';
    }
  });

  document.getElementById('adminTeamForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('adminTeamMsg');
    if (!selectedTeamImage) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please upload or choose a photo first.'; return; }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Adding…';
    try {
      await addDoc(teamCol, {
        name: document.getElementById('teamName').value.trim(),
        role: document.getElementById('teamRole').value.trim(),
        isOwner: document.getElementById('teamIsOwner').checked,
        image: selectedTeamImage,
        createdAt: serverTimestamp()
      });
      e.target.reset();
      selectedTeamImage = null;
      document.getElementById('teamImagePreview').style.display = 'none';
      document.getElementById('teamImageStatus').textContent = '';
      msg.style.color = 'var(--blue)'; msg.textContent = 'Team member added!';
      loadAdminTeam();
      loadTeam();
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not add team member.';
    }
  });

  async function loadAdminTeam() {
    const list = document.getElementById('adminTeamList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const snap = await getDocs(query(teamCol, orderBy('createdAt', 'asc')));
      list.innerHTML = snap.empty ? '<p style="color:var(--muted);font-size:13px;">No team members yet.</p>' : '';
      snap.forEach(docSnap => {
        const t = docSnap.data();
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${t.isOwner ? '⭐ ' : ''}${escapeHtml(t.name || 'Unnamed')}</b>
            <span>${escapeHtml(t.role || '')}</span>
          </div>
          <div class="actions">
            <button class="mini-btn" data-action="change-team-image" data-id="${docSnap.id}">🖼️ Change Photo</button>
            <button class="mini-btn danger" data-action="delete-team" data-id="${docSnap.id}">Delete</button>
          </div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('[data-action="change-team-image"]').forEach(btn => {
        btn.addEventListener('click', () => openGalleryPicker(btn.dataset.id, 'team'));
      });
      list.querySelectorAll('[data-action="delete-team"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Remove this team member?')) return;
          await deleteDoc(doc(db, 'team', btn.dataset.id));
          loadAdminTeam();
          loadTeam();
        });
      });
      compactifyRowActions('adminTeamList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load team.</p>';
    }
  }

  async function loadTeam() {
    const grid = document.getElementById('teamGrid');
    if (!firebaseReady) return;
    grid.innerHTML = skeletonGridHtml(4);
    try {
      const snap = await getDocs(query(teamCol, orderBy('createdAt', 'asc')));
      if (snap.empty) {
        grid.innerHTML = emptyStateHtml('👥', 'Team info coming soon!');
        return;
      }
      const members = [];
      snap.forEach(d => members.push(d.data()));
      members.sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0));
      grid.innerHTML = members.map(t => `
        <div class="team-card ${t.isOwner ? 'owner' : ''} reveal in-view">
          <div class="team-avatar"><div class="team-avatar-inner"><img src="${t.image}" alt="${escapeHtml(t.name || 'Team member')}, ${escapeHtml(t.role || '')} at Creative Canvas Studio" loading="lazy"></div></div>
          <h3>${escapeHtml(t.name || '')}</h3>
          <span class="team-role">${escapeHtml(t.role || '')}</span>
        </div>`).join('');
    } catch (err) { grid.innerHTML = errorStateHtml("Couldn't load the team right now — please refresh the page."); }
  }
  if (firebaseReady) loadTeam();

  /* ---------------- FAQ section — also doubles as SEO content + FAQPage schema ---------------- */
  const faqData = [
    { q: 'How much does photography or videography cost in Sri Lanka?', a: "Pricing depends on the package and coverage hours — see our Packages section for exact rates in Rs., from personal shoots and birthdays to full-day weddings. Live USD/USDT conversion is shown too, and every price is upfront with no hidden fees." },
    { q: 'Do you offer wedding photography in Colombo, Kandy, and across Sri Lanka?', a: "Yes — we cover weddings, engagements, and events island-wide, including Colombo, Kandy, Galle, and other cities across Sri Lanka. Our team travels for shoots; just let us know your event location when you book." },
    { q: 'How do I book a photographer or videographer with Creative Canvas Studio?', a: 'Pick a package under Packages, add it to your cart, fill in your event date, time, and location, then checkout. You can pay an advance online or discuss payment with us directly — your booking is saved automatically the moment you checkout.' },
    { q: 'Do you provide drone (aerial) photography and videography?', a: "Yes, we offer dronography for weddings, real estate, commercial shoots, and events — see the Commercial, Food & Drone section under Packages for pricing." },
    { q: 'How long does it take to receive edited photos and videos?', a: "Turnaround time varies by package and season, but we always confirm an estimated delivery timeline when your booking is finalized. Once your files are ready and fully paid, you'll get a direct Google Drive download link in your account." },
    { q: 'Is an advance payment required to confirm a booking?', a: "For most bookings, yes — an advance secures your date. You can pay via Binance Pay or bank transfer (NSB / Bank of Ceylon) directly in the cart, or discuss a custom arrangement with our team on WhatsApp." },
    { q: 'What is your cancellation and refund policy?', a: 'Advance payments are refundable if you cancel more than 7 days before your event. Full details are in our Terms of Service, linked in the footer.' },
    { q: "Is Creative Canvas Studio really Sri Lanka's first all-in-one online booking studio?", a: 'Yes — we built Sri Lanka\'s first fully online booking platform for photography, videography, dronography, and editing, so you can browse packages, check live availability, and book everything in one place without back-and-forth calls.' }
  ];

  function renderFAQ() {
    const list = document.getElementById('faqList');
    if (!list) return;
    list.innerHTML = faqData.map((f, i) => `
      <div class="faq-item" data-faq-index="${i}">
        <h3>${escapeHtml(f.q)} <svg class="faq-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></h3>
        <div class="faq-answer">${escapeHtml(f.a)}</div>
      </div>`).join('');
    list.querySelectorAll('.faq-item').forEach(item => {
      item.addEventListener('click', () => item.classList.toggle('open'));
    });

    // Structured data so Google can show these as rich FAQ results / featured snippets
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqData.map(f => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    };
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'faqSchema';
    script.textContent = JSON.stringify(schema);
    document.getElementById('faqSchema')?.remove();
    document.head.appendChild(script);
  }
  renderFAQ();

  document.getElementById('adminProductForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('adminProductMsg');
    const tiers = collectTiers('prodTiersList');
    if (!tiers.length) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please add at least one price tier with a label and price.'; return; }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Adding…';
    try {
      await addDoc(productsCol, {
        section: document.getElementById('prodSection').value.trim(),
        name: document.getElementById('prodName').value.trim(),
        description: document.getElementById('prodDesc').value.trim(),
        tiers: tiers,
        image: selectedProductImage,
        createdAt: serverTimestamp()
      });
      e.target.reset();
      selectedProductImage = null;
      document.getElementById('prodImagePreview').style.display = 'none';
      document.getElementById('prodImageStatus').textContent = '';
      document.getElementById('prodTiersList').innerHTML = '';
      addTierRow('Photo', ''); addTierRow('Video', ''); addTierRow('Full Combo', '');
      msg.style.color = 'var(--blue)'; msg.textContent = 'Package added!';
      loadAdminProducts();
      loadShopProducts();
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not add package.';
    }
  });

  document.getElementById('adminPortfolioForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = document.getElementById('adminPortfolioMsg');
    msg.style.color = 'var(--muted)'; msg.textContent = 'Adding…';
    try {
      await addDoc(portfolioCol, {
        image: document.getElementById('portImage').value.trim(),
        caption: document.getElementById('portCaption').value.trim(),
        category: document.getElementById('portCategory').value || null,
        videoUrl: document.getElementById('portVideo').value.trim() || null,
        createdAt: serverTimestamp()
      });
      e.target.reset();
      msg.style.color = 'var(--blue)'; msg.textContent = 'Added to portfolio!';
      loadAdminPortfolio();
      loadPortfolio();
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not add item.';
    }
  });

  async function loadAdminPortfolio() {
    const list = document.getElementById('adminPortfolioList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const snap = await getDocs(query(portfolioCol, orderBy('createdAt', 'desc')));
      list.innerHTML = snap.empty ? '<p style="color:var(--muted);font-size:13px;">No portfolio items yet.</p>' : '';
      snap.forEach(docSnap => {
        const p = docSnap.data();
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.innerHTML = `
          <div class="info">
            <b>${escapeHtml(p.caption || 'Untitled')}</b>
            <span>${p.videoUrl ? '🎬 Video tile' : '📷 Photo tile'}</span>
          </div>
          <div class="actions"><button class="mini-btn danger" data-action="delete-portfolio" data-id="${docSnap.id}">Delete</button></div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('[data-action="delete-portfolio"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Remove this from the portfolio?')) return;
          await deleteDoc(doc(db, 'portfolio', btn.dataset.id));
          loadAdminPortfolio();
          loadPortfolio();
        });
      });
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load portfolio.</p>';
    }
  }

  async function getPopularPackageNames() {
    if (!firebaseReady) return [];
    try {
      const snap = await getDocs(packagePopularityCol);
      const counts = [];
      snap.forEach(d => counts.push({ name: d.data().name, count: d.data().count || 0 }));
      counts.sort((a, b) => b.count - a.count);
      // Top package(s) tied for #1 all get the badge; only if there's real signal (count > 0)
      const top = counts.filter(c => c.count > 0 && c.count === (counts[0]?.count || 0));
      return top.map(c => c.name);
    } catch (e) { return []; }
  }
  function bumpPackagePopularity(name) {
    if (!firebaseReady || !name) return;
    const safeId = name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 120) || 'unknown';
    runTransaction(db, async (tx) => {
      const ref = doc(db, 'packagePopularity', safeId);
      const snap = await tx.get(ref);
      if (snap.exists()) tx.update(ref, { count: (snap.data().count || 0) + 1 });
      else tx.set(ref, { name, count: 1 });
    }).catch(() => { /* non-critical */ });
  }

  function trackRecentlyViewed(name, image) {
    if (!name) return;
    try {
      let list = JSON.parse(localStorage.getItem('ccs-recently-viewed') || '[]');
      list = list.filter(x => x.name !== name);
      list.unshift({ name, image });
      list = list.slice(0, 8);
      localStorage.setItem('ccs-recently-viewed', JSON.stringify(list));
    } catch (e) { /* non-critical */ }
  }
  function renderRecentlyViewedStrip() {
    const wrap = document.getElementById('recentlyViewedStrip');
    if (!wrap) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem('ccs-recently-viewed') || '[]'); } catch (e) { list = []; }
    if (!list.length) { wrap.style.display = 'none'; return; }
    wrap.style.display = 'block';
    wrap.innerHTML = `<h4>Recently Viewed</h4><div class="rv-track">${list.map(item => `
      <div class="rv-chip" data-rv-name="${escapeHtml(item.name)}">
        ${item.image ? `<img src="${item.image}" alt="${escapeHtml(item.name)}">` : ''}
        <span>${escapeHtml(item.name)}</span>
      </div>`).join('')}</div>`;
    wrap.querySelectorAll('.rv-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const target = Array.from(document.querySelectorAll('#shopGrid .product-card')).find(c => c.dataset.pkgName === chip.dataset.rvName);
        if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.style.outline = '2px solid var(--pink)'; setTimeout(() => target.style.outline = '', 1500); }
      });
    });
  }

  async function loadShopProducts() {
    const grid = document.getElementById('shopGrid');
    if (!firebaseReady) return;
    grid.innerHTML = skeletonGridHtml(6);
    try {
      const rate = await getUsdtRate();
      const rateBadge = document.getElementById('todayRateBadge');
      if (rate) {
        rateBadge.style.display = 'inline-flex';
        rateBadge.innerHTML = `💱 Today's Rate: <b>1 USD ≈ Rs. ${rate.toLocaleString(undefined, { maximumFractionDigits: 2 })}</b>`;
      }
      // Oldest-first so sections appear in the order the admin first created them
      const snap = await getDocs(query(productsCol, orderBy('createdAt', 'asc')));
      if (snap.empty) {
        grid.innerHTML = emptyStateHtml('📦', 'Packages coming soon — check back shortly.');
        return;
      }
      const sectionOrder = [];
      const grouped = {};
      snap.forEach(docSnap => {
        const p = { ...docSnap.data(), _id: docSnap.id };
        const sec = p.section || p.category || 'Packages';
        if (!grouped[sec]) { grouped[sec] = []; sectionOrder.push(sec); }
        grouped[sec].push(p);
      });

      // Most Popular badge — tally package names across past booking requests, mark the top one.
      let mostPopularName = null;
      try {
        const bookingSnap = await getDocs(bookingRequestsCol);
        const tally = {};
        bookingSnap.forEach(d => {
          (d.data().items || []).forEach(it => {
            const base = (it.name || '').split(' (')[0]; // strip "(Tier)" suffix
            if (base) tally[base] = (tally[base] || 0) + 1;
          });
        });
        let topCount = 0;
        Object.entries(tally).forEach(([name, count]) => { if (count > topCount) { topCount = count; mostPopularName = name; } });
        if (topCount < 2) mostPopularName = null; // don't show badge until there's real signal
      } catch (e) { /* non-critical */ }

      grid.innerHTML = sectionOrder.map(sec => `
        <div class="shop-category-block reveal in-view" data-pkg-section>
          <h3>${escapeHtml(sec)}</h3>
          <div class="shop-grid">
            ${grouped[sec].map(p => {
              const tiers = p.tiers && p.tiers.length ? p.tiers : (p.price ? [{ label: p.category || 'Price', price: p.price }] : []);
              return `
              <div class="product-card reveal in-view" data-pkg-search="${escapeHtml(((p.name || '') + ' ' + (p.description || '')).toLowerCase())}" data-pkg-id="${p._id}" data-pkg-name="${escapeHtml(p.name || 'Package')}" data-pkg-image="${p.image || ''}">
                ${p.image ? `
                  <div class="product-img-wrap">
                    <img class="product-img" src="${p.image}" alt="${escapeHtml(p.name || 'Package')} — Creative Canvas Studio photography package in Sri Lanka" loading="lazy">
                    <button type="button" class="view-image-btn" data-view-img="${p.image}" aria-label="View full image">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      View
                    </button>
                  </div>` : `<div class="product-img"></div>`}
                <div class="product-body">
                  ${mostPopularName && p.name === mostPopularName ? '<span class="pkg-popular-badge">🔥 Most Popular</span>' : ''}
                  <h3>${escapeHtml(p.name || 'Package')}</h3>
                  ${p.description ? `<p>${escapeHtml(p.description)}</p>` : ''}
                  <div class="tier-pick-row">
                    ${tiers.map((t, i) => {
                      const usdVal = rate ? (t.price / rate) : null;
                      return `<button type="button" class="tier-pick-btn add-to-cart-btn" data-id="${p._id}-${i}" data-name="${escapeHtml(p.name || 'Package')} (${escapeHtml(t.label)})" data-price="${t.price}">
                        <b>${escapeHtml(t.label)}</b>
                        Rs. ${t.price.toLocaleString()}${usdVal ? ` <span>≈$${usdVal.toFixed(2)}</span>` : ''}
                      </button>`;
                    }).join('')}
                  </div>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>`).join('');
      document.querySelectorAll('[data-view-img]').forEach(btn => {
        btn.addEventListener('click', () => {
          const card = btn.closest('.product-card');
          if (card) trackRecentlyViewed(card.dataset.pkgName, card.dataset.pkgImage);
          openImageLightbox(btn.dataset.viewImg, false);
        });
      });
      document.querySelectorAll('#shopGrid .add-to-cart-btn').forEach(btn => {
        const card = btn.closest('.product-card');
        if (card) btn.addEventListener('click', () => trackRecentlyViewed(card.dataset.pkgName, card.dataset.pkgImage));
      });
      renderRecentlyViewedStrip();

      // Product structured data — helps packages show pricing directly in Google search results
      const allProducts = [];
      sectionOrder.forEach(sec => grouped[sec].forEach(p => allProducts.push(p)));
      const productSchema = allProducts.filter(p => p.tiers && p.tiers.length).map(p => {
        const prices = p.tiers.map(t => t.price);
        return {
          '@type': 'Product',
          name: p.name || 'Package',
          description: p.description || `${p.name} — professional photography/videography package from Creative Canvas Studio, Sri Lanka.`,
          image: p.image || undefined,
          brand: { '@type': 'Brand', name: 'Creative Canvas Studio' },
          offers: {
            '@type': 'AggregateOffer',
            priceCurrency: 'LKR',
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            availability: 'https://schema.org/InStock'
          }
        };
      });
      if (productSchema.length) {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = 'productSchema';
        script.textContent = JSON.stringify(productSchema);
        document.getElementById('productSchema')?.remove();
        document.head.appendChild(script);
      }

      document.querySelectorAll('.add-to-cart-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (!currentUser) { addToCart(btn.dataset.id, btn.dataset.name, parseFloat(btn.dataset.price)); return; }
          addToCart(btn.dataset.id, btn.dataset.name, parseFloat(btn.dataset.price));
          const original = btn.innerHTML;
          btn.innerHTML = '<b>Added! ✓</b>';
          setTimeout(() => { btn.innerHTML = original; }, 1200);
        });
      });
    } catch (err) { grid.innerHTML = errorStateHtml("Couldn't load packages right now — please refresh the page."); }
  }
  if (firebaseReady) loadShopProducts();

  document.getElementById('packageSearchInput')?.addEventListener('input', (e) => {
    const term = e.target.value.trim().toLowerCase();
    document.querySelectorAll('#shopGrid [data-pkg-search]').forEach(card => {
      const match = !term || card.getAttribute('data-pkg-search').includes(term);
      card.classList.toggle('pkg-hidden', !match);
    });
    document.querySelectorAll('#shopGrid [data-pkg-section]').forEach(block => {
      const anyVisible = block.querySelectorAll('[data-pkg-search]:not(.pkg-hidden)').length > 0;
      block.classList.toggle('pkg-hidden', !anyVisible);
    });
  });

  function getYouTubeEmbed(url) {
    const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
    return m ? `https://www.youtube.com/embed/${m[1]}` : null;
  }
  function getVimeoEmbed(url) {
    const m = url.match(/vimeo\.com\/(\d+)/);
    return m ? `https://player.vimeo.com/video/${m[1]}` : null;
  }

  function getPortfolioFavs() {
    try { return JSON.parse(localStorage.getItem('ccs-portfolio-favs') || '[]'); } catch (e) { return []; }
  }
  function togglePortfolioFav(id, itemEl) {
    let favs = getPortfolioFavs();
    const btn = itemEl.querySelector('.p-fav-btn');
    const nowFav = !favs.includes(id);
    favs = nowFav ? [...favs, id] : favs.filter(f => f !== id);
    localStorage.setItem('ccs-portfolio-favs', JSON.stringify(favs));
    btn.classList.toggle('is-fav', nowFav);
    if (nowFav) {
      const burst = document.createElement('div');
      burst.className = 'p-heart-burst';
      burst.textContent = '♥';
      itemEl.appendChild(burst);
      setTimeout(() => burst.remove(), 700);
    }
  }

  let portfolioItemsCache = [];
  async function loadPortfolio() {
    const grid = document.getElementById('portfolioGrid');
    if (!firebaseReady) return;
    grid.innerHTML = skeletonGridHtml(6);
    try {
      const snap = await getDocs(query(portfolioCol, orderBy('createdAt', 'desc')));
      if (snap.empty) {
        grid.innerHTML = emptyStateHtml('🎬', 'Portfolio coming soon — check back shortly.');
        return;
      }
      grid.innerHTML = '';
      const favIds = getPortfolioFavs();
      portfolioItemsCache = [];
      const categories = new Set();
      snap.forEach(docSnap => {
        const p = docSnap.data();
        const isVideo = !!p.videoUrl;
        const isFav = favIds.includes(docSnap.id);
        if (p.category) categories.add(p.category);
        portfolioItemsCache.push(p);
        const item = document.createElement('div');
        item.className = 'portfolio-item reveal in-view';
        item.dataset.favId = docSnap.id;
        item.dataset.category = p.category || '';
        item.dataset.pIndex = portfolioItemsCache.length - 1;
        item.innerHTML = `
          <img src="${p.image || ''}" alt="${escapeHtml(p.caption || 'Portfolio work')} — Creative Canvas Studio photography and videography portfolio, Sri Lanka" loading="lazy">
          ${isVideo ? `<div class="play-badge"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="rgba(0,0,0,0.35)"/><path d="M10 8l6 4-6 4z"/></svg></div>` : `<div class="p-preview-hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>Preview</div>`}
          <button type="button" class="p-fav-btn ${isFav ? 'is-fav' : ''}" aria-label="Favorite this photo" title="Double-tap the photo to favorite">♥</button>
          ${p.caption ? `<div class="p-caption">${escapeHtml(p.caption)}</div>` : ''}
        `;
        // Single click opens the lightbox; a fast double click/tap instead toggles favorite (with a heart-burst animation).
        let clickTimer = null;
        item.addEventListener('click', (e) => {
          if (e.target.closest('.p-fav-btn')) return; // handled separately below
          if (clickTimer) {
            clearTimeout(clickTimer);
            clickTimer = null;
            togglePortfolioFav(docSnap.id, item);
          } else {
            clickTimer = setTimeout(() => { clickTimer = null; openLightbox(p, portfolioItemsCache.length - 1); }, 260);
          }
        });
        item.querySelector('.p-fav-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          togglePortfolioFav(docSnap.id, item);
        });
        grid.appendChild(item);
      });
      renderPortfolioFilterPills(Array.from(categories));
    } catch (err) { grid.innerHTML = errorStateHtml("Couldn't load the portfolio right now — please refresh the page."); }
  }
  const categoryLabels = { Wedding: '💍 Wedding', Birthday: '🎂 Birthday & Family', Portrait: '📸 Portrait', Commercial: '🏢 Commercial', Drone: '🚁 Drone', Editing: '🎬 Editing' };
  function renderPortfolioFilterPills(categories) {
    const wrap = document.getElementById('portfolioFilterPills');
    if (!categories.length) { wrap.style.display = 'none'; return; }
    wrap.style.display = 'flex';
    wrap.innerHTML = `<button type="button" class="active" data-cat="">All</button>` +
      categories.map(c => `<button type="button" data-cat="${escapeHtml(c)}">${categoryLabels[c] || escapeHtml(c)}</button>`).join('');
    wrap.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        wrap.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const cat = btn.dataset.cat;
        document.querySelectorAll('#portfolioGrid .portfolio-item').forEach(item => {
          item.style.display = (!cat || item.dataset.category === cat) ? '' : 'none';
        });
      });
    });
  }
  if (firebaseReady) loadPortfolio();

  document.getElementById('waitlistBtn')?.addEventListener('click', async () => {
    const msg = document.getElementById('waitlistMsg');
    const dateVal = document.getElementById('waitlistDate').value;
    if (!dateVal) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please pick a date first.'; return; }
    if (!currentUser) { msg.style.color = 'var(--pink)'; msg.textContent = 'Please sign in first so we know how to reach you.'; return; }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Checking that date…';
    try {
      const calSnap = await getDoc(doc(db, 'publicCalendar', dateVal));
      if (!calSnap.exists()) {
        msg.style.color = 'var(--gold)';
        msg.textContent = `${dateVal} isn't booked yet — you can book it right now! No need to join the waitlist.`;
        return;
      }
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not check that date. Please try again.';
      return;
    }
    msg.style.color = 'var(--muted)'; msg.textContent = 'Adding you to the waitlist…';
    try {
      await addDoc(waitlistCol, {
        date: dateVal, customerEmail: currentUser.email, customerName: currentUser.displayName || null,
        notified: false, createdAt: serverTimestamp()
      });
      msg.style.color = 'var(--blue)'; msg.textContent = `You're on the waitlist for ${dateVal}. We'll email you if it opens up!`;
      document.getElementById('waitlistDate').value = '';
    } catch (err) {
      msg.style.color = 'var(--pink)'; msg.textContent = 'Could not join waitlist. Please try again.';
    }
  });

  function openImageLightbox(dataUrl, isPdf) {
    const content = document.getElementById('lightboxContent');
    content.innerHTML = isPdf
      ? `<iframe src="${dataUrl}" style="width:85vw;height:85vh;border:none;border-radius:12px;background:#fff;"></iframe>`
      : `<img src="${dataUrl}" alt="Payment proof">`;
    document.getElementById('lightboxModal').style.display = 'flex';
  }

  let lightboxIndex = -1;
  function openLightbox(p, index) {
    lightboxIndex = (typeof index === 'number') ? index : -1;
    const content = document.getElementById('lightboxContent');
    const yt = p.videoUrl ? getYouTubeEmbed(p.videoUrl) : null;
    const vm = p.videoUrl ? getVimeoEmbed(p.videoUrl) : null;
    if (yt || vm) {
      content.innerHTML = `<iframe src="${yt || vm}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    } else {
      content.innerHTML = `<img src="${p.image || ''}" alt="${escapeHtml(p.caption || '')}">`;
    }
    const hasNav = lightboxIndex >= 0 && portfolioItemsCache.length > 1;
    document.getElementById('lightboxPrev').style.display = hasNav ? 'flex' : 'none';
    document.getElementById('lightboxNext').style.display = hasNav ? 'flex' : 'none';
    document.getElementById('lightboxModal').style.display = 'flex';
  }
  function lightboxStep(dir) {
    if (lightboxIndex < 0 || !portfolioItemsCache.length) return;
    lightboxIndex = (lightboxIndex + dir + portfolioItemsCache.length) % portfolioItemsCache.length;
    openLightbox(portfolioItemsCache[lightboxIndex], lightboxIndex);
  }
  document.getElementById('lightboxPrev')?.addEventListener('click', (e) => { e.stopPropagation(); lightboxStep(-1); });
  document.getElementById('lightboxNext')?.addEventListener('click', (e) => { e.stopPropagation(); lightboxStep(1); });
  document.addEventListener('keydown', (e) => {
    if (document.getElementById('lightboxModal').style.display !== 'flex') return;
    if (e.key === 'ArrowLeft') lightboxStep(-1);
    if (e.key === 'ArrowRight') lightboxStep(1);
  });
  // Swipe left/right to navigate on touch devices
  (function initLightboxSwipe() {
    const modal = document.getElementById('lightboxModal');
    if (!modal) return;
    let startX = 0;
    modal.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    modal.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) lightboxStep(dx > 0 ? -1 : 1);
    }, { passive: true });
  })();
  document.getElementById('lightboxClose')?.addEventListener('click', () => {
    document.getElementById('lightboxModal').style.display = 'none';
    document.getElementById('lightboxContent').innerHTML = '';
    lightboxIndex = -1;
  });
  document.getElementById('lightboxModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'lightboxModal') {
      e.target.style.display = 'none';
      document.getElementById('lightboxContent').innerHTML = '';
      lightboxIndex = -1;
    }
  });

  /* ---------------- Cart ---------------- */
  let cart = [];
  try { cart = JSON.parse(localStorage.getItem('ccs_cart') || '[]'); } catch (e) { cart = []; }

  function saveCart() {
    try { localStorage.setItem('ccs_cart', JSON.stringify(cart)); } catch (e) { /* ignore */ }
  }

  function addToCart(id, name, price) {
    if (!currentUser) {
      showGreetToast('👋 Please sign in first — it only takes a moment, then you can add packages to your cart!');
      openAuthModal();
      return;
    }
    const existing = cart.find(i => i.id === id);
    if (existing) existing.qty += 1;
    else cart.push({ id, name, price, qty: 1 });
    saveCart();
    renderCart();
  }

  function updateCheckoutStepDots() {
    const steps = document.querySelectorAll('#checkoutSteps .checkout-step');
    if (!steps.length) return;
    const dateFilled = !!document.getElementById('cartEventDate')?.value;
    const paymentStarted = document.getElementById('advanceNowPanel')?.style.display === 'block'
      || document.querySelector('.advance-choice-btn.picked');
    steps.forEach(s => {
      const step = s.dataset.step;
      const active = step === 'cart' || (step === 'details' && dateFilled) || (step === 'payment' && paymentStarted);
      s.classList.toggle('active', !!active);
    });
  }
  document.getElementById('cartEventDate')?.addEventListener('change', updateCheckoutStepDots);

  async function renderFrequentlyBookedTogether() {
    const wrap = document.getElementById('frequentlyBookedWrap');
    if (!wrap || !firebaseReady || !cart.length) return;
    try {
      const bookingSnap = await getDocs(bookingRequestsCol);
      const cartNames = new Set(cart.map(i => i.name.split(' (')[0]));
      const coCounts = {};
      bookingSnap.forEach(d => {
        const names = (d.data().items || []).map(it => (it.name || '').split(' (')[0]);
        const hasCartItem = names.some(n => cartNames.has(n));
        if (!hasCartItem) return;
        names.forEach(n => { if (!cartNames.has(n) && n) coCounts[n] = (coCounts[n] || 0) + 1; });
      });
      const top = Object.entries(coCounts).sort((a, b) => b[1] - a[1]).slice(0, 2);
      if (!top.length) { wrap.style.display = 'none'; return; }
      // Find matching product cards on the page for image/price
      const matches = top.map(([name]) => {
        const card = Array.from(document.querySelectorAll('#shopGrid .product-card')).find(c => c.dataset.pkgName === name);
        const priceBtn = card?.querySelector('.tier-pick-btn');
        return card ? { name, image: card.dataset.pkgImage, id: priceBtn?.dataset.id, price: priceBtn?.dataset.price, tierName: priceBtn?.dataset.name } : null;
      }).filter(Boolean);
      if (!matches.length) { wrap.style.display = 'none'; return; }
      wrap.style.display = 'block';
      wrap.innerHTML = `<p style="font-size:11.5px;color:var(--muted);margin:14px 0 6px;text-transform:uppercase;letter-spacing:0.5px;">Frequently booked together</p>` +
        matches.map(m => `
          <div class="freq-booked-item">
            ${m.image ? `<img src="${m.image}" alt="${escapeHtml(m.name)}">` : ''}
            <div class="fb-info"><b>${escapeHtml(m.name)}</b></div>
            <button type="button" class="mini-btn" data-fb-add="${m.id}" data-fb-name="${escapeHtml(m.tierName || m.name)}" data-fb-price="${m.price || 0}">+ Add</button>
          </div>`).join('');
      wrap.querySelectorAll('[data-fb-add]').forEach(btn => {
        btn.addEventListener('click', () => {
          addToCart(btn.dataset.fbAdd, btn.dataset.fbName, parseFloat(btn.dataset.fbPrice));
          renderFrequentlyBookedTogether();
        });
      });
    } catch (e) { wrap.style.display = 'none'; }
  }

  function renderCart() {
    const count = cart.reduce((sum, i) => sum + i.qty, 0);
    const countEl = document.getElementById('cartCount');
    countEl.textContent = count;
    countEl.style.display = count > 0 ? 'flex' : 'none';
    updateStickyCartBar();

    const list = document.getElementById('cartItemsList');
    const totalRow = document.getElementById('cartTotalRow');
    const eventDetails = document.getElementById('cartEventDetails');
    const advanceSection = document.getElementById('cartAdvanceSection');
    const stepsBar = document.getElementById('checkoutSteps');
    const estNote = document.getElementById('estimatedCompletionNote');
    if (!cart.length) {
      list.innerHTML = '<p style="color:var(--muted);font-size:14px;">Your cart is empty. Add a package to get started.</p>';
      totalRow.style.display = 'none';
      eventDetails.style.display = 'none';
      advanceSection.style.display = 'none';
      stepsBar.style.display = 'none';
      estNote.style.display = 'none';
      document.getElementById('frequentlyBookedWrap').style.display = 'none';
      return;
    }
    stepsBar.style.display = 'flex';
    estNote.style.display = 'block';
    updateCheckoutStepDots();
    renderFrequentlyBookedTogether();
    eventDetails.style.display = 'block';
    advanceSection.style.display = 'block';
    let total = 0;
    list.innerHTML = cart.map(item => {
      total += item.price * item.qty;
      return `
        <div class="cart-item">
          <div class="cart-item-info">
            <b>${escapeHtml(item.name)}</b>
            <span>Rs. ${item.price.toLocaleString()} each</span>
          </div>
          <div class="qty-control">
            <button type="button" data-action="dec" data-id="${item.id}">−</button>
            <span>${item.qty}</span>
            <button type="button" data-action="inc" data-id="${item.id}">+</button>
          </div>
        </div>`;
    }).join('');
    totalRow.style.display = 'flex';
    if (pendingReferralDiscount && cart.length) {
      if (!selectedDiscountItemId || !cart.find(i => i.id === selectedDiscountItemId)) {
        selectedDiscountItemId = cart[0].id;
      }
      const pct = getOrGenerateDiscount(total);
      const targetItem = cart.find(i => i.id === selectedDiscountItemId);
      const targetLineTotal = targetItem.price * targetItem.qty;
      const discounted = total - (targetLineTotal * pct / 100);
      document.getElementById('cartTotalAmount').innerHTML = `<span style="text-decoration:line-through;color:var(--muted);font-weight:400;font-size:12px;">Rs. ${total.toLocaleString()}</span> Rs. ${Math.round(discounted).toLocaleString()} <span style="color:var(--gold-text);font-size:11px;">(${pct}% off ${escapeHtml(targetItem.name)})</span>`;
      const picker = document.getElementById('discountItemPicker');
      picker.style.display = 'block';
      picker.innerHTML = `
        <label style="font-size:12px;color:var(--gold-text);display:block;margin-bottom:6px;">🎉 Apply your ${pct}% wallet discount to:</label>
        <select id="discountItemSelect" style="width:100%;background:var(--bg-alt);border:1px solid var(--line);border-radius:10px;padding:9px 12px;color:var(--text);font-family:'Inter';font-size:13px;">
          ${cart.map(i => `<option value="${i.id}" ${i.id === selectedDiscountItemId ? 'selected' : ''}>${escapeHtml(i.name)}</option>`).join('')}
        </select>`;
      document.getElementById('discountItemSelect').addEventListener('change', (e) => {
        selectedDiscountItemId = e.target.value;
        renderCart();
      });
    } else {
      document.getElementById('cartTotalAmount').textContent = 'Rs. ' + total.toLocaleString();
      const picker = document.getElementById('discountItemPicker');
      if (picker) picker.style.display = 'none';
    }

    list.querySelectorAll('[data-action="inc"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = cart.find(i => i.id === btn.dataset.id);
        if (item) { item.qty += 1; saveCart(); renderCart(); }
      });
    });
    list.querySelectorAll('[data-action="dec"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = cart.find(i => i.id === btn.dataset.id);
        if (item) {
          item.qty -= 1;
          if (item.qty <= 0) cart = cart.filter(i => i.id !== btn.dataset.id);
          saveCart(); renderCart();
        }
      });
    });
  }
  renderCart();

  /* ---------------- Chat Assistant (scripted, on-topic only, EN/SI) ---------------- */
  let chatLang = 'en';
  const chatKB = [
    {
      keywords: ['hi', 'hello', 'hey', 'ayubowan', 'ආයුබෝවන්', 'හලෝ'],
      en: "Hi there! 👋 I'm the Canvas Assistant. Ask me about our services, packages, pricing, discounts, booking, or payments!",
      si: "ආයුබෝවන්! 👋 මම Canvas Assistant. අපේ services, packages, prices, discounts, booking, payments ගැන අහන්න!"
    },
    {
      keywords: ['service', 'services', 'what do you do', 'offer', 'සේවා', 'මොනවද කරන්නේ'],
      en: "We offer Photography, Videography, Dronography (drone shots), and professional Editing — solo or as Combo packages. Check the 'Services' and 'Packages' sections above!",
      si: "අපි Photography, Videography, Dronography (drone), සහ Editing සේවා දෙනවා — තනි තනි හෝ Combo packages විදිහට. උඩ 'Services' සහ 'Packages' sections බලන්න!"
    },
    {
      key: 'packages',
      keywords: ['price', 'pricing', 'cost', 'package', 'packages', 'how much', 'ගාන', 'මිල', 'පැකේජ්'],
      en: "Prices vary by package — scroll to the 'Packages' section for exact rates in Rs., with live USD/USDT conversion shown too. Add one to your cart to get started!",
      si: "Price එක package එකට අනුව වෙනස්. 'Packages' section එකට scroll කරලා බලන්න — Rs. + live USD/USDT rate එකත් පේනවා. Cart එකට add කරලා පටන් ගන්න!"
    },
    {
      keywords: ['discount', 'offer price', 'referral', 'refer', 'leaderboard', 'ඩිස්කවුන්ට්', 'වට්ටම', 'reffral'],
      en: "We have a Referral Program! 🎁 Refer friends, top the monthly leaderboard, and win a random 0–10% discount voucher. It only runs during certain months of the year — if it's active, you'll see 'Referrals' in your account menu after signing in, or a countdown on the homepage if it's about to open.",
      si: "අපිට Referral Program එකක් තියෙනවා! 🎁 මිතුරන් refer කරලා, මාසේ leaderboard එකේ පලවෙනි වුනොත් 0–10% discount එකක් ලැබෙනවා. මේක අවුරුද්දේ නිශ්චිත මාස වලට විතරයි run වෙන්නේ — active නම් sign in වුනාට පස්සේ 'Referrals' පේනවා, ළඟදීම open වෙනවා නම් countdown එකක් homepage එකේ පේනවා."
    },
    {
      key: 'booking',
      keywords: ['book', 'booking', 'how to book', 'order', 'confirm', 'බුක්', 'ඕඩර්'],
      en: "Easy! Pick a package under 'Packages', add it to your cart 🛒, fill in your event date/time/location (a Google Maps link is required for location), choose advance payment or discuss with us, then checkout via WhatsApp. Your booking is also saved on our end automatically, even before we reply.",
      si: "ලේසියි! 'Packages' එකෙන් package එකක් තෝරලා cart 🛒 එකට දාන්න, event date/time/location දාන්න (location එකට Google Maps link එකක්ම ඕනේ), advance payment එකක් හෝ admin එක්ක discuss කරන්න තෝරලා WhatsApp එකෙන් checkout කරන්න. Booking එක අපේ පැත්තෙනුත් auto-ම save වෙනවා, අපි reply කරන්න කලින්ම."
    },
    {
      keywords: ['payment', 'pay', 'advance', 'binance', 'bank', 'account number', 'ගෙවීම', 'ගෙවන්නේ', 'බැංකු'],
      en: "We accept Binance Pay and bank transfer (National Savings Bank / Bank of Ceylon). Full details and a live USD/USDT conversion appear once you're checking out an advance payment in your cart — you can upload your payment screenshot or a PDF as proof right there.",
      si: "Binance Pay එකෙන් හෝ bank transfer (National Savings Bank / Bank of Ceylon) එකෙන් ගෙවන්න පුළුවන්. Cart එකේ advance payment step එකේදී full details + live USD/USDT rate පේනවා — payment screenshot එකක් හෝ PDF එකක් ඒ තැනින්ම upload කරන්න."
    },
    {
      keywords: ['contact', 'whatsapp', 'phone', 'number', 'email', 'reach', 'සම්බන්ධ', 'දුරකථන'],
      en: "You can reach us on WhatsApp at +94 71 793 5537, or email adeeshadasuniduwara@gmail.com — the 'Contact' section has quick links too!",
      si: "WhatsApp +94 71 793 5537, හෝ email adeeshadasuniduwara@gmail.com — 'Contact' section එකේත් links තියෙනවා!"
    },
    {
      keywords: ['available', 'availability', 'calendar', 'free date', 'busy', 'දින', 'available ද'],
      en: "Check our 'Calendar' section for a full year view — booked days are highlighted in pink. If your date is already taken, you can join the Waitlist right there and we'll email you if it opens up.",
      si: "අවුරුද්දේ full calendar එකට 'Calendar' section එක බලන්න — booked දවස් pink color එකෙන් highlight වෙලා තියෙනවා. ඔබට ඕන දවස booked නම්, ඒ තැනින්ම Waitlist එකට join වෙන්න, open වුනොත් email කරන්නම්."
    },
    {
      keywords: ['waitlist', 'wait list', 'notify me', 'ඉන්න ලැයිස්තුව'],
      en: "If your preferred date is already booked, scroll to the Calendar section and use the waitlist form there — enter the date and we'll email you the moment it becomes free.",
      si: "ඔබට ඕන දවස booked නම්, Calendar section එකේ waitlist form එකෙන් join වෙන්න — දවස දාන්න, free වුනාම email කරන්නම්."
    },
    {
      keywords: ['team', 'who', 'owner', 'photographer', 'කවුද', 'ටීම්'],
      en: "Meet our team under the 'Team' section — our founder and specialists in photography, videography, dronography, and editing, with real photos.",
      si: "'Team' section එකේ අපේ team ගැන දැනගන්න — founder සහ photography, videography, dronography, editing specialists ලා, real photos එක්ක."
    },
    {
      keywords: ['drone', 'aerial', 'dronography', 'ඩ්‍රෝන්'],
      en: "Yes, we do aerial/drone coverage — check the 'Commercial, Food & Drone' section under Packages for pricing.",
      si: "ඔව්, drone coverage කරනවා — Packages එකේ relevant section එකේ prices බලන්න."
    },
    {
      keywords: ['review', 'rating', 'feedback', 'reviews', 'රිවිව්'],
      en: "Check the 'Reviews' section for real feedback from past clients, with an auto-calculated average star rating — you can leave your own review (with a photo!) after signing in.",
      si: "'Reviews' section එකේ අපේ past clients ලාගේ feedback + average star rating බලන්න — sign in වෙලා ඔබටත් review එකක් (photo එකක් සමඟත්) දාන්න පුළුවන්!"
    },
    {
      keywords: ['sign up', 'signup', 'register', 'account', 'create account', 'login', 'log in', 'sign in', 'ගිණුම', 'ලොග්'],
      en: "You need an account to browse or book — sign up with email (we'll send a 6-digit verification code) or sign in directly with Google. It's quick and free!",
      si: "Site එක browse කරන්නවත්, book කරන්නවත් account එකක් ඕනේ — email එකෙන් sign up කරන්න (6-digit verification code එකක් යනවා) හෝ Google එකෙන් කෙලින්ම sign in වෙන්න. ලේසියි, free.'"
    },
    {
      keywords: ['track', 'my order', 'order status', 'drive link', 'download', 'delivery', 'ඕඩර් track'],
      en: "Once signed in, go to 'My Orders' from your account menu to see progress, payment status, and — once ready and fully paid — your Google Drive download link.",
      si: "Sign in වුනාට පස්සේ account menu එකේ 'My Orders' බලන්න — progress, payment status, ready වුනාට සහ full payment complete වුනාට Drive link එකත් එතන පේනවා."
    },
    {
      keywords: ['cancel', 'refund', 'reschedule', 'policy', 'terms', 'cancellation', 'cancel karanna'],
      en: "See our full Terms of Service & Cancellation Policy in the footer — advance payments are refundable if you cancel more than 7 days before your event.",
      si: "පූර්ණ Terms of Service & Cancellation Policy footer එකේ තියෙනවා — Event එකට දවස් 7කට කලින් cancel කළොත් advance payment එක refund කරන්නම්."
    },
    {
      keywords: ['language', 'sinhala', 'english', 'භාෂාව', 'සිංහල'],
      en: "You can switch the site between English and Sinhala using the EN/සිං button in the navigation bar.",
      si: "Navigation bar එකේ EN/සිං button එකෙන් site එක English/Sinhala දෙකටම switch කරන්න පුළුවන්."
    },
    {
      keywords: ['portfolio', 'work', 'gallery', 'photos', 'previous work', 'sample', 'කෘති'],
      en: "Check the 'Portfolio' section for a gallery of our recent work — click any tile to view it larger, some are videos too!",
      si: "'Portfolio' section එකේ අපේ recent work ටික gallery එකක් විදිහට තියෙනවා — tile එකක් click කළොත් ලොකුවෙන් බලන්න පුළුවන්, video tiles ත් තියෙනවා."
    },
    {
      keywords: ['location', 'sri lanka', 'where', 'address', 'ලංකාව', 'කොහෙද'],
      en: "We're based in Sri Lanka and are proud to be Sri Lanka's first all-in-one online booking studio for photography, videography, dronography, and editing.",
      si: "අපි ලංකාවේ පදනම් වුනු studio එකක්, ලංකාවේ පළමු all-in-one online booking photography/videography/dronography/editing studio එකයි."
    }
  ];
  const chatFallback = {
    en: "I can only help with questions about Creative Canvas Studio — our services, packages, pricing, booking, payments, referrals, orders, or policies. Could you rephrase, or WhatsApp us directly at +94 71 793 5537?",
    si: "මට උදව් කරන්න පුළුවන් Creative Canvas Studio ගැන ප්‍රශ්න වලට විතරයි — services, packages, price, booking, payments, referrals, orders, policies. ආයෙත් අහන්න, නැත්නම් WhatsApp +94 71 793 5537 එකෙන් අහන්න."
  };
  const chatGreeting = {
    en: "Hi! 👋 I'm the Canvas Assistant — ask me anything about our services, packages, or booking process. You can also tap the mic to talk to me!",
    si: "ආයුබෝවන්! 👋 මම Canvas Assistant — services, packages, booking ගැන ඕනම දෙයක් අහන්න. Mic එකෙන් කථා කරලත් අහන්න පුළුවන්!"
  };
  function getPersonalizedChatGreeting() {
    const hour = new Date().getHours();
    const timeGreetEn = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const timeGreetSi = hour < 12 ? 'සුභ උදෑසනක්' : hour < 17 ? 'සුභ දහවලක්' : 'සුභ සන්ධ්‍යාවක්';
    const firstName = (typeof currentUser !== 'undefined' && currentUser && currentUser.displayName)
      ? currentUser.displayName.split(' ')[0] : null;
    if (firstName) {
      return chatLang === 'si'
        ? `${timeGreetSi}, ${firstName}! 👋 ආයෙත් ඇවිත් සතුටුයි. මොනවද අද උදව් කරන්නේ?`
        : `${timeGreetEn}, ${firstName}! 👋 Great to see you again — what can I help with today?`;
    }
    return chatGreeting[chatLang];
  }
  const chatSuggestionsList = {
    en: ['What services do you offer?', 'How much does it cost?', 'How do I book?', 'Any discounts?'],
    si: ['මොනවද services?', 'ගාන කීයද?', 'Book කරන්නෙ කොහොමද?', 'Discount තියෙනවද?']
  };

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[m][n];
  }

  function matchChatKB(input) {
    const norm = input.toLowerCase().trim();
    // Pass 1: exact substring match (fast path, most common case)
    for (const entry of chatKB) {
      if (entry.keywords.some(k => norm.includes(k.toLowerCase()))) return entry;
    }
    // Pass 2: fuzzy match — tolerate typos and near-misses (e.g. "pacage", "bookng", singlish spelling)
    const words = norm.split(/\s+/).filter(w => w.length > 2);
    let best = null, bestScore = 0;
    for (const entry of chatKB) {
      for (const k of entry.keywords) {
        const kw = k.toLowerCase();
        if (kw.length < 4) continue; // skip very short keywords, too noisy for fuzzy matching
        for (const w of words) {
          const dist = levenshtein(w, kw);
          const tolerance = kw.length <= 5 ? 1 : 2;
          if (dist <= tolerance) {
            const score = kw.length - dist;
            if (score > bestScore) { bestScore = score; best = entry; }
          }
        }
      }
    }
    return bestScore >= 3 ? best : null;
  }

  function addChatMsg(text, who, logId) {
    const body = document.getElementById('chatBody');
    const el = document.createElement('div');
    el.className = 'chat-msg ' + who;
    el.textContent = text;
    body.appendChild(el);
    if (who === 'bot' && logId && firebaseReady) {
      const fb = document.createElement('div');
      fb.className = 'chat-feedback-row';
      fb.innerHTML = `<button type="button" data-fb="up" aria-label="Helpful">👍</button><button type="button" data-fb="down" aria-label="Not helpful">👎</button>`;
      fb.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', () => {
          updateDoc(doc(db, 'chatLogs', logId), { feedback: btn.dataset.fb }).catch(() => {});
          fb.querySelectorAll('button').forEach(b => b.classList.remove('picked'));
          btn.classList.add('picked');
        });
      });
      body.appendChild(fb);
    }
    body.scrollTop = body.scrollHeight;
  }

  function renderChatSuggestions() {
    const box = document.getElementById('chatSuggestions');
    box.innerHTML = chatSuggestionsList[chatLang].map(s => `<button type="button" class="chat-suggestion-btn">${s}</button>`).join('');
    box.querySelectorAll('.chat-suggestion-btn').forEach(btn => {
      btn.addEventListener('click', () => sendChatMessage(btn.textContent));
    });
  }

  const chatOccasions = [
    { label: '💍 Wedding', section: '👰 Weddings (Full Day Coverage 8-10 Hours)' },
    { label: '🎂 Birthday', section: '🎂 Personal & Family Shoots' },
    { label: '📸 Portrait', section: '🎂 Personal & Family Shoots' },
    { label: '🏢 Commercial', section: '🏢 Commercial, Food & Drone' },
    { label: '🚁 Drone', section: '🏢 Commercial, Food & Drone' }
  ];

  async function logChatQuestion(text, matched, priority) {
    if (!firebaseReady) return null;
    try {
      const ref = await addDoc(collection(db, 'chatLogs'), {
        text: text.slice(0, 300), matched: !!matched, matchedKey: matched ? (matched.key || 'general') : null,
        priority: !!priority, createdAt: serverTimestamp()
      });
      return ref.id;
    } catch (e) { return null; /* non-critical, never block the chat over logging */ }
  }

  async function renderPackageCarousel() {
    const body = document.getElementById('chatBody');
    if (!firebaseReady) return;
    try {
      const snap = await getDocs(query(productsCol, orderBy('createdAt', 'asc')));
      const items = [];
      snap.forEach(d => { const p = d.data(); if (p.image) items.push(p); });
      if (!items.length) return;
      const wrap = document.createElement('div');
      wrap.className = 'chat-carousel';
      wrap.innerHTML = items.slice(0, 8).map(p => {
        const tier = (p.tiers && p.tiers[0]) || null;
        return `<div class="chat-carousel-card">
          <img src="${p.image}" alt="${escapeHtml(p.name || '')}">
          <b>${escapeHtml(p.name || '')}</b>
          ${tier ? `<span>From Rs. ${tier.price.toLocaleString()}</span>` : ''}
        </div>`;
      }).join('');
      body.appendChild(wrap);
      body.scrollTop = body.scrollHeight;
    } catch (e) { /* non-critical */ }
  }

  function renderBookingOccasionChips() {
    const body = document.getElementById('chatBody');
    const wrap = document.createElement('div');
    wrap.className = 'chat-suggestions';
    wrap.style.marginTop = '2px';
    wrap.innerHTML = chatOccasions.map(o => `<button type="button" class="chat-suggestion-btn" data-occasion="${escapeHtml(o.section)}">${o.label}</button>`).join('');
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
    wrap.querySelectorAll('[data-occasion]').forEach(btn => {
      btn.addEventListener('click', () => {
        wrap.remove();
        addChatMsg(btn.textContent, 'user');
        const msg = chatLang === 'si'
          ? `හොඳයි! "${btn.dataset.occasion}" කියන section එකේ ඔබට ගැලපෙන packages තියෙනවා — පහළ Packages එකට scroll කරලා බලන්න!`
          : `Great choice! Head to the "${btn.dataset.occasion}" section under Packages — that's exactly what fits. Scroll down to take a look!`;
        addChatMsg(msg, 'bot');
        document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
        document.getElementById('chatWindow').classList.remove('open');
      });
    });
  }

  function renderWhatsAppHandoff(question) {
    const body = document.getElementById('chatBody');
    const wrap = document.createElement('div');
    wrap.style.margin = '6px 0';
    const waMsg = encodeURIComponent(`Hi! I asked your website assistant: "${question}" — could you help me with this?`);
    wrap.innerHTML = `<a href="https://wa.me/94717935537?text=${waMsg}" target="_blank" rel="noopener" class="chat-suggestion-btn" style="display:inline-flex;text-decoration:none;">💬 Ask a real person on WhatsApp</a>`;
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
  }

  const chatMsgTimestamps = [];
  const chatBadWords = ['fuck', 'shit', 'bitch', 'asshole', 'bastard', 'wanker', 'ponnaya', 'hutta', 'pako']; // common EN/Sinhala-transliterated profanity
  function isProfane(text) {
    const lower = text.toLowerCase();
    return chatBadWords.some(w => lower.includes(w));
  }
  function containsSuspiciousLink(text) {
    return /(https?:\/\/|www\.|\.(xyz|top|click|loan|win)\b)/i.test(text) && !/wa\.me|whatsapp\.com|maps\.app\.goo\.gl|goo\.gl\/maps/i.test(text);
  }
  const escalationWords = ['refund', 'complaint', 'complain', 'scam', 'terrible', 'awful', 'angry', 'furious', 'disappointed', 'cancel my order', 'not happy', 'unacceptable', 'lawyer', 'refund karanna', 'aiyoo'];
  function isEscalation(text) {
    const lower = text.toLowerCase();
    return escalationWords.some(w => lower.includes(w));
  }
  const chatQuickTopics = {
    en: [{ label: '📸 Packages', q: 'What packages do you offer?' }, { label: '📅 Book Now', q: 'How do I book?' }, { label: '💬 Talk to a human', q: '__whatsapp__' }],
    si: [{ label: '📸 Packages', q: 'ලබාදෙන services මොනවද?' }, { label: '📅 Book Now', q: 'Book කරන්නේ කොහොමද?' }, { label: '💬 කෙනෙක් එක්ක කතා කරන්න', q: '__whatsapp__' }]
  };
  function renderPostAnswerChips() {
    const body = document.getElementById('chatBody');
    const wrap = document.createElement('div');
    wrap.className = 'chat-suggestions chat-post-chips';
    wrap.innerHTML = chatQuickTopics[chatLang].map(t => `<button type="button" class="chat-suggestion-btn" data-q="${escapeHtml(t.q)}">${t.label}</button>`).join('');
    wrap.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.q === '__whatsapp__') { renderWhatsAppHandoff(''); return; }
        sendChatMessage(btn.dataset.q);
      });
    });
    body.appendChild(wrap);
    body.scrollTop = body.scrollHeight;
  }

  function sendChatMessage(text) {
    if (!text.trim()) return;

    // Rate-limit: more than 6 messages within 10 seconds looks like spam/abuse
    const now = Date.now();
    while (chatMsgTimestamps.length && now - chatMsgTimestamps[0] > 10000) chatMsgTimestamps.shift();
    if (chatMsgTimestamps.length >= 6) {
      addChatMsg(chatLang === 'si' ? 'ටිකක් හෙමින්! මොහොතක් ඉන්නකෝ 🙏' : "You're sending messages a bit fast — please slow down a little 🙏", 'bot');
      return;
    }
    chatMsgTimestamps.push(now);

    addChatMsg(text, 'user');
    document.getElementById('chatInput').value = '';
    const body = document.getElementById('chatBody');

    if (isProfane(text)) {
      addChatMsg(chatLang === 'si'
        ? 'කරුණාකර වචන තෝරලා කතා කරමු 🙏 ඔබට උදව් කරන්න මම මෙතන ඉන්නවා.'
        : "Let's keep things friendly 🙏 I'm here to help — what would you like to know?", 'bot');
      return;
    }
    if (containsSuspiciousLink(text)) {
      addChatMsg(chatLang === 'si'
        ? 'සමාවෙන්න, links වලට reply කරන්න බෑ. ඔබේ ප්‍රශ්නය text එකෙන්ම type කරන්න.'
        : "Sorry, I can't process links here — please type your question in plain text.", 'bot');
      return;
    }

    const escalated = isEscalation(text);
    const typing = document.createElement('div');
    typing.className = 'chat-typing';
    typing.innerHTML = '<span></span><span></span><span></span>';
    body.appendChild(typing);
    body.scrollTop = body.scrollHeight;
    setTimeout(async () => {
      typing.remove();
      const match = matchChatKB(text);
      const logId = await logChatQuestion(text, match, escalated);
      if (escalated) {
        addChatMsg(chatLang === 'si'
          ? 'මේක serious කරුණක් වගේ පේනවා — කරුණාකර අපේ team එකට කෙලින්ම කතා කරන්න, ඉක්මනටම help කරන්නම්.'
          : "This sounds important — let's get you straight to our team so we can help right away.", 'bot', logId);
        renderWhatsAppHandoff(text);
        return;
      }
      addChatMsg(match ? match[chatLang] : chatFallback[chatLang], 'bot', logId);
      if (match && match.key === 'packages') renderPackageCarousel();
      if (match && match.key === 'booking') renderBookingOccasionChips();
      if (!match) renderWhatsAppHandoff(text);
      else renderPostAnswerChips();
    }, 500 + Math.random() * 500);
  }

  (function initCanvasCursorBubbles() {
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || window.innerWidth < 768) return; // skip on mobile/touch and for users who prefer less motion
    const brandColors = [
      'rgba(255,176,32,0.55)',  // gold
      'rgba(255,61,119,0.55)',  // pink
      'rgba(139,47,232,0.5)',   // purple
      'rgba(47,155,240,0.5)'    // blue
    ];
    // Elements where a "paint splash" would be distracting — skip spawning bubbles over these
    const busySelector = 'img, button, a, input, textarea, select, video, iframe, svg, .modal-overlay, nav, .cart-fab, .chat-fab, .chat-window, .product-card, .portfolio-item, .team-card, .review-card, .admin-order-row, .tier-pick-btn, .mini-btn';
    let lastSpawn = 0;
    document.addEventListener('mousemove', (e) => {
      const now = Date.now();
      if (now - lastSpawn < 90) return; // throttle — a light sprinkle, not a firehose
      if (e.target.closest(busySelector)) return; // only over genuinely empty canvas space
      lastSpawn = now;
      const bubble = document.createElement('div');
      bubble.className = 'canvas-bubble';
      const size = 10 + Math.random() * 22;
      bubble.style.width = size + 'px';
      bubble.style.height = size + 'px';
      bubble.style.left = e.clientX + 'px';
      bubble.style.top = e.clientY + 'px';
      const color = brandColors[Math.floor(Math.random() * brandColors.length)];
      bubble.style.background = `radial-gradient(circle, ${color}, transparent 70%)`;
      document.body.appendChild(bubble);
      setTimeout(() => bubble.remove(), 1000);
    }, { passive: true });
  })();

  function showProactiveChatBubble(customMsg) {
    if (localStorage.getItem('ccs-chat-proactive-dismissed')) return;
    const fab = document.getElementById('chatFab');
    const win = document.getElementById('chatWindow');
    if (!fab || win.classList.contains('open') || document.querySelector('.chat-proactive-bubble')) return;
    const rect = fab.getBoundingClientRect();
    const bubble = document.createElement('div');
    bubble.className = 'chat-proactive-bubble';
    bubble.style.left = Math.min(rect.left, window.innerWidth - 220) + 'px';
    bubble.style.bottom = (window.innerHeight - rect.top + 12) + 'px';
    bubble.innerHTML = `<span class="close-x">&times;</span>${customMsg || (chatLang === 'si' ? 'උදව් ඕනද? 👋 මගෙන් අහන්න!' : 'Need help? 👋 Ask me anything!')}`;
    document.body.appendChild(bubble);
    const dismiss = () => { bubble.remove(); localStorage.setItem('ccs-chat-proactive-dismissed', '1'); };
    bubble.querySelector('.close-x').addEventListener('click', (e) => { e.stopPropagation(); dismiss(); });
    bubble.addEventListener('click', () => { dismiss(); fab.click(); });
    setTimeout(() => { if (document.body.contains(bubble)) dismiss(); }, 12000);
  }
  const chatIdleFillers = {
    en: [
      'Need help? 👋 Ask me anything!',
      '📸 Tip: golden hour (just after sunrise or before sunset) gives the softest, most flattering light for portraits.',
      '🇱🇰 Fun fact: Sri Lanka is home to 8 UNESCO World Heritage Sites — great backdrops for a shoot!',
      "Still exploring? 👋 I'm happy to help you find the right package."
    ],
    si: [
      'උදව් ඕනද? 👋 මගෙන් අහන්න!',
      '📸 Tip: හිරු උදාවෙන් පස්සේ/බැසීමට කලින් ("golden hour") එකේ ලස්සනම ලයිට් එක portrait වලට.',
      '🇱🇰 Fun fact: ලංකාවේ UNESCO World Heritage Sites 8ක් තියෙනවා — shoot එකකට ලස්සන backgrounds!',
      'තාම බලනවද? 👋 හරි package එක හොයාගන්න උදව් කරන්නම්.'
    ]
  };
  (function initProactiveChatGreeting() {
    setTimeout(() => {
      const list = chatIdleFillers[chatLang];
      showProactiveChatBubble(list[Math.floor(Math.random() * list.length)]);
    }, 25000);
  })();

  // Exit-intent: cursor rushes toward the top of the browser (about to close tab/go back) — offer help once.
  (function initExitIntentChatNudge() {
    if (window.innerWidth < 768) return; // desktop cursor behavior only
    let triggered = false;
    document.addEventListener('mouseout', (e) => {
      if (triggered || e.clientY > 8 || e.relatedTarget) return;
      triggered = true;
      showProactiveChatBubble(chatLang === 'si' ? 'යනවද? 👋 යන්න කලින් මොනවහරි අහන්නද?' : "Leaving already? 👋 Anything I can help with first?");
    });
  })();

  (function initChatFabDrag() {
    const fab = document.getElementById('chatFab');
    if (!fab) return;
    let dragging = false, moved = false, startX, startY, startLeft, startTop;

    function openChatWindow() {
      const win = document.getElementById('chatWindow');
      const wasOpen = win.classList.contains('open');
      win.classList.toggle('open');
      if (!wasOpen && document.getElementById('chatBody').children.length === 0) {
        addChatMsg(getPersonalizedChatGreeting(), 'bot');
        renderChatSuggestions();
      }
    }

    // Restore a previously saved position (drag persists across visits)
    try {
      const saved = JSON.parse(localStorage.getItem('ccs-chat-fab-pos') || 'null');
      if (saved) {
        fab.style.left = Math.min(saved.left, window.innerWidth - 60) + 'px';
        fab.style.top = Math.min(saved.top, window.innerHeight - 60) + 'px';
        fab.style.bottom = 'auto';
      }
    } catch (e) { /* non-critical */ }

    fab.addEventListener('pointerdown', (e) => {
      dragging = true; moved = false;
      fab.classList.add('dragging');
      const rect = fab.getBoundingClientRect();
      startX = e.clientX; startY = e.clientY;
      startLeft = rect.left; startTop = rect.top;
      fab.setPointerCapture(e.pointerId);
    });
    fab.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX, dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      if (!moved) return;
      const size = fab.offsetWidth;
      const newLeft = Math.max(4, Math.min(window.innerWidth - size - 4, startLeft + dx));
      const newTop = Math.max(4, Math.min(window.innerHeight - size - 4, startTop + dy));
      fab.style.left = newLeft + 'px';
      fab.style.top = newTop + 'px';
      fab.style.bottom = 'auto';
    });
    fab.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      fab.classList.remove('dragging');
      try { fab.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) {
        const rect = fab.getBoundingClientRect();
        localStorage.setItem('ccs-chat-fab-pos', JSON.stringify({ left: rect.left, top: rect.top }));
      } else {
        openChatWindow();
      }
    });
  })();
  document.getElementById('chatClose')?.addEventListener('click', () => document.getElementById('chatWindow').classList.remove('open'));
  document.getElementById('chatClearBtn')?.addEventListener('click', () => {
    if (!confirm(chatLang === 'si' ? 'Chat history එක clear කරන්නද?' : 'Clear this chat history?')) return;
    const body = document.getElementById('chatBody');
    body.innerHTML = '';
    document.getElementById('chatSuggestions').innerHTML = '';
    addChatMsg(getPersonalizedChatGreeting(), 'bot');
    renderChatSuggestions();
  });
  document.getElementById('chatSendBtn')?.addEventListener('click', () => sendChatMessage(document.getElementById('chatInput').value));

  (function initChatVoiceInput() {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
    const micBtn = document.getElementById('chatMicBtn');
    if (!SpeechRecognitionAPI || !micBtn) { if (micBtn) micBtn.style.display = 'none'; return; }
    const recognition = new SpeechRecognitionAPI();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    let listening = false;

    micBtn.addEventListener('click', () => {
      if (listening) { recognition.stop(); return; }
      try {
        recognition.start();
        listening = true;
        micBtn.classList.add('listening');
        document.getElementById('chatInput').placeholder = 'Listening…';
      } catch (e) { /* already started */ }
    });
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      document.getElementById('chatInput').value = transcript;
      sendChatMessage(transcript);
    };
    recognition.onend = () => {
      listening = false;
      micBtn.classList.remove('listening');
      document.getElementById('chatInput').placeholder = chatLang === 'si' ? 'අහන්න…' : 'Ask about our services…';
    };
    recognition.onerror = () => {
      listening = false;
      micBtn.classList.remove('listening');
      document.getElementById('chatInput').placeholder = chatLang === 'si' ? 'අහන්න…' : 'Ask about our services…';
    };
  })();
  document.getElementById('chatInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChatMessage(e.target.value); });
  document.getElementById('chatLangEn')?.addEventListener('click', () => {
    chatLang = 'en';
    document.getElementById('chatLangEn').classList.add('active');
    document.getElementById('chatLangSi').classList.remove('active');
    document.getElementById('chatInput').placeholder = 'Ask about our services…';
    renderChatSuggestions();
  });
  document.getElementById('chatLangSi')?.addEventListener('click', () => {
    chatLang = 'si';
    document.getElementById('chatLangSi').classList.add('active');
    document.getElementById('chatLangEn').classList.remove('active');
    document.getElementById('chatInput').placeholder = 'අහන්න…';
    renderChatSuggestions();
  });

  document.getElementById('cartFab')?.addEventListener('click', () => {
    renderCart();
    document.getElementById('cartModal').style.display = 'flex';
  });
  document.getElementById('cartClose')?.addEventListener('click', () => { document.getElementById('cartModal').style.display = 'none'; });
  document.getElementById('cartModal')?.addEventListener('click', (e) => { if (e.target.id === 'cartModal') e.target.style.display = 'none'; });

  function updateStickyCartBar() {
    const bar = document.getElementById('stickyCartBar');
    if (!bar) return;
    const count = cart.reduce((sum, i) => sum + i.qty, 0);
    if (!count) { bar.classList.remove('show'); return; }
    const total = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
    document.getElementById('stickyCartBarText').textContent = `${count} item${count > 1 ? 's' : ''} in cart`;
    document.getElementById('stickyCartBarTotal').textContent = `Rs. ${total.toLocaleString()} →`;
    // Only show once the shopper has scrolled to/past the packages section — avoids covering the hero on mobile
    const shopSection = document.getElementById('shop');
    if (shopSection && shopSection.getBoundingClientRect().top < window.innerHeight) {
      bar.classList.add('show');
    }
  }
  document.getElementById('stickyCartBar')?.addEventListener('click', () => {
    renderCart();
    document.getElementById('cartModal').style.display = 'flex';
  });
  window.addEventListener('scroll', () => { if (cart.length) updateStickyCartBar(); }, { passive: true });

  (function initBackToTop() {
    const btn = document.getElementById('backToTopBtn');
    if (!btn) return;
    window.addEventListener('scroll', () => {
      btn.classList.toggle('show', window.scrollY > window.innerHeight * 0.8);
    }, { passive: true });
    btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  })();

  // Condensed sticky header — shrinks logo/padding once the page is scrolled
  (function initStickyHeader() {
    const header = document.querySelector('header');
    if (!header) return;
    window.addEventListener('scroll', () => {
      header.classList.toggle('scrolled', window.scrollY > 40);
    }, { passive: true });
  })();

  // Highlight the nav link for whichever section is currently in view while scrolling
  (function initActiveNavHighlight() {
    const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'))
      .filter(a => a.getAttribute('href').length > 1); // skip bare href="#" links (e.g. Sign In) — not a valid section id
    if (!navLinks.length) return;
    const sections = navLinks
      .map(a => { try { return { link: a, el: document.querySelector(a.getAttribute('href')) }; } catch (e) { return null; } })
      .filter(s => s && s.el);
    if (!sections.length) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const match = sections.find(s => s.el === entry.target);
        if (!match) return;
        if (entry.isIntersecting) {
          navLinks.forEach(a => a.classList.remove('nav-active'));
          match.link.classList.add('nav-active');
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px', threshold: 0 });
    sections.forEach(s => observer.observe(s.el));
  })();


  function getOrGenerateDiscount(subtotal) {
    if (referralDiscountPercent === null) {
      const threshold = 15000;
      const range = subtotal < threshold ? [0, 5] : [5, 10];
      referralDiscountPercent = +(range[0] + Math.random() * (range[1] - range[0])).toFixed(1);
    }
    return referralDiscountPercent;
  }

  let cartAdvanceChoice = null;
  let cartAdvanceProof = null;
  let cartAdvanceProofIsPdf = false;
  let cartAdvanceProofOcrPassed = null;

  document.querySelectorAll('.advance-choice-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      cartAdvanceChoice = btn.dataset.choice;
      document.querySelectorAll('.advance-choice-btn').forEach(b => {
        b.classList.toggle('btn-primary', b === btn);
        b.classList.toggle('btn-outline', b !== btn);
      });
      document.getElementById('advanceNowPanel').style.display = cartAdvanceChoice === 'now' ? 'block' : 'none';
      document.getElementById('cartAdvanceMsg').textContent = '';
      updateCheckoutStepDots();
    });
  });

  document.getElementById('advanceProofInput')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const nameEl = document.getElementById('advanceProofFileName');
    const previewEl = document.getElementById('advanceProofPreview');
    const ocrEl = document.getElementById('advanceProofOcrStatus');
    ocrEl.innerHTML = '';
    if (file.type === 'application/pdf') {
      if (file.size > 900000) { document.getElementById('cartAdvanceMsg').textContent = 'PDF too large — please keep it under 900KB.'; return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        cartAdvanceProof = ev.target.result;
        cartAdvanceProofIsPdf = true;
        previewEl.style.display = 'none';
        nameEl.textContent = '📄 ' + file.name;
        ocrEl.innerHTML = `<p style="font-size:12px;color:var(--muted);margin-top:6px;">PDFs can't be auto-checked — our team will review it manually.</p>`;
      };
      reader.readAsDataURL(file);
    } else {
      cartAdvanceProof = await compressImageFile(file);
      cartAdvanceProofIsPdf = false;
      previewEl.src = cartAdvanceProof;
      previewEl.style.display = 'block';
      nameEl.textContent = '';
      ocrEl.innerHTML = `<p style="font-size:12px;color:var(--muted);margin-top:6px;">🔍 Checking image…</p>`;
      const ocrResult = await verifyPaymentProofOCR(cartAdvanceProof);
      cartAdvanceProofOcrPassed = ocrResult.checked ? !!ocrResult.foundAccount : null;
      ocrEl.innerHTML = paymentProofWarningHtml(ocrResult);
    }
  });

  // Basic automated check: does the uploaded screenshot actually contain our payment details?
  // Uses Tesseract.js (free, runs entirely in the browser) to read text from the image and
  // look for our account numbers / Binance ID / a date pattern. This is a soft warning only —
  // OCR isn't perfect, so it never blocks checkout, it just flags proofs worth a closer look.
  const knownPaymentIdentifiers = ['1247653592', '300076095594', '71698183'];
  async function verifyPaymentProofOCR(dataUrl) {
    if (!window.Tesseract) return { checked: false };
    try {
      const result = await window.Tesseract.recognize(dataUrl, 'eng');
      const text = (result.data.text || '').replace(/[^a-zA-Z0-9]/g, '');
      const foundAccount = knownPaymentIdentifiers.some(id => text.includes(id));
      const foundDate = /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/.test(result.data.text || '') || /\d{4}[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}/.test(result.data.text || '');
      return { checked: true, foundAccount, foundDate };
    } catch (e) {
      console.error('OCR check failed:', e);
      return { checked: false };
    }
  }
  function paymentProofWarningHtml(ocrResult) {
    if (!ocrResult || !ocrResult.checked) return '';
    if (ocrResult.foundAccount) return `<p style="font-size:12px;color:#4cd964;margin-top:6px;">✓ Our payment details were found in this image.</p>`;
    return `<p style="font-size:12px;color:var(--gold-text);margin-top:6px;">⚠️ We couldn't automatically find our account number in this image — please double-check you uploaded the right screenshot. This won't stop your checkout; our team will review it manually too.</p>`;
  }

  function isGoogleMapsLink(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, '');
      return (
        (host === 'maps.app.goo.gl') ||
        (host === 'goo.gl' && u.pathname.startsWith('/maps')) ||
        (host === 'maps.google.com') ||
        (host === 'google.com' && u.pathname.startsWith('/maps'))
      );
    } catch (e) { return false; }
  }

  document.getElementById('cartCheckoutBtn')?.addEventListener('click', async () => {
    if (!cart.length) { alert('Your cart is empty.'); return; }
    const eventMsg = document.getElementById('cartEventMsg');
    const eventDate = document.getElementById('cartEventDate').value;
    const eventTime = document.getElementById('cartEventTime').value;
    const eventLocation = document.getElementById('cartEventLocation').value.trim();
    eventMsg.textContent = '';
    if (!eventDate) { eventMsg.textContent = 'Please choose your event date.'; return; }
    if (!eventTime) { eventMsg.textContent = 'Please choose your event start time.'; return; }
    if (!eventLocation) { eventMsg.textContent = 'Please add your location as a Google Maps link.'; return; }
    if (!isGoogleMapsLink(eventLocation)) { eventMsg.textContent = 'That doesn\'t look like a Google Maps link. Open Google Maps, share the location, and paste the link here.'; return; }

    const advanceMsgEl = document.getElementById('cartAdvanceMsg');
    advanceMsgEl.textContent = '';
    if (!cartAdvanceChoice) { advanceMsgEl.textContent = 'Please choose whether you\'ll pay an advance now or discuss it with us.'; return; }
    if (cartAdvanceChoice === 'now' && !cartAdvanceProof) { advanceMsgEl.textContent = 'Please upload your payment proof (PDF or screenshot).'; return; }

    // Open the WhatsApp tab immediately (synchronously) so mobile browsers don't block it as a popup —
    // we fill in the real URL after the Firestore save finishes.
    const waWindow = window.open('', '_blank');

    let total = 0;
    let lines = cart.map(i => {
      total += i.price * i.qty;
      return `- ${i.name} x${i.qty} (Rs. ${(i.price * i.qty).toLocaleString()})`;
    });
    let discountLine = '';
    let finalTotal = total;
    if (pendingReferralDiscount) {
      const pct = getOrGenerateDiscount(total);
      const targetItem = cart.find(i => i.id === selectedDiscountItemId) || cart[0];
      const targetLineTotal = targetItem.price * targetItem.qty;
      finalTotal = Math.round(total - (targetLineTotal * pct / 100));
      discountLine = `\n\n🎉 I won the raffle match and I got ${pct}% discount on "${targetItem.name}"!\nDiscounted Total: Rs. ${finalTotal.toLocaleString()}`;
    }
    const advanceLine = cartAdvanceChoice === 'now'
      ? `\n\n💳 Advance Payment: Paid now — proof uploaded on the website (check Admin Panel → Booking Requests)`
      : `\n\n💬 Advance Payment: Would like to discuss with the team`;
    const eventDateFormatted = new Date(eventDate + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const msg = `Hi! I'd like to book:\n${lines.join('\n')}\n\nTotal: Rs. ${total.toLocaleString()}${discountLine}\n\n📅 Event Date: ${eventDateFormatted}\n⏰ Start Time: ${eventTime}\n📍 Location: ${eventLocation}${advanceLine}${currentUser ? `\n\nMy account email: ${currentUser.email}` : ''}`;

    // Save this booking request to Firestore first, so it's never lost even if the WhatsApp message gets missed.
    try {
      await addDoc(bookingRequestsCol, {
        customerEmail: currentUser ? currentUser.email : null,
        customerName: currentUser ? (currentUser.displayName || null) : null,
        items: cart.map(i => ({ name: i.name, price: i.price, qty: i.qty })),
        total, finalTotal, discountPercent: pendingReferralDiscount ? referralDiscountPercent : null,
        eventDate, eventTime, eventLocation,
        advanceChoice: cartAdvanceChoice,
        advanceProof: cartAdvanceChoice === 'now' ? cartAdvanceProof : null,
        advanceProofIsPdf: cartAdvanceProofIsPdf,
        advanceProofOcrPassed: cartAdvanceProofOcrPassed,
        advanceConfirmed: false,
        status: 'new', createdAt: serverTimestamp()
      });
      createNotification('admin', null, `📦 New booking from ${currentUser ? (currentUser.displayName || currentUser.email) : 'a guest'} — Rs. ${finalTotal.toLocaleString()}`);
    } catch (e) { console.error('Booking request save failed:', e); }

    const waUrl = `https://wa.me/94717935537?text=${encodeURIComponent(msg)}`;
    if (waWindow) waWindow.location.href = waUrl;
    else window.open(waUrl, '_blank');
    if (pendingReferralDiscount && currentUser) {
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          hasReferralDiscount: false, referralDiscountPercent: referralDiscountPercent, referralDiscountUsedAt: serverTimestamp()
        });
        pendingReferralDiscount = false;
        selectedDiscountItemId = null;
        referralDiscountPercent = null;
      } catch (e) { /* non-critical */ }
    }
    cart = []; saveCart(); renderCart();
    document.getElementById('cartEventDate').value = '';
    document.getElementById('cartEventTime').value = '';
    document.getElementById('cartEventLocation').value = '';
    cartAdvanceChoice = null; cartAdvanceProof = null; cartAdvanceProofIsPdf = false; cartAdvanceProofOcrPassed = null;
    document.querySelectorAll('.advance-choice-btn').forEach(b => { b.classList.remove('btn-primary'); b.classList.add('btn-outline'); });
    document.getElementById('advanceNowPanel').style.display = 'none';
    document.getElementById('advanceProofFileName').textContent = '';
    document.getElementById('advanceProofPreview').style.display = 'none';
  });

  async function loadAdminCustomers() {
    const list = document.getElementById('adminCustomersList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    try {
      const customers = {};
      const reviewSnap = await getDocs(reviewsCol);
      reviewSnap.forEach(d => {
        const r = d.data();
        if (r.email) {
          customers[r.email] = customers[r.email] || { email: r.email, name: r.name, sources: [] };
          customers[r.email].sources.push('Left a review');
        }
      });
      const orderSnap = await getDocs(ordersCol);
      orderSnap.forEach(d => {
        const o = d.data();
        if (o.customerEmail) {
          customers[o.customerEmail] = customers[o.customerEmail] || { email: o.customerEmail, name: null, sources: [] };
          customers[o.customerEmail].sources.push('Order: ' + (o.title || 'Untitled'));
        }
      });
      try {
        const userSnap = await getDocs(usersCol);
        userSnap.forEach(d => {
          const u = d.data();
          if (u.email) {
            customers[u.email] = customers[u.email] || { email: u.email, name: u.name, sources: [] };
            customers[u.email].name = customers[u.email].name || u.name;
            customers[u.email].whatsapp = u.whatsapp || null;
            if (!customers[u.email].sources.length) customers[u.email].sources.push('Signed up');
          }
        });
      } catch (e) { /* non-critical */ }
      try {
        const tagSnap = await getDocs(collection(db, 'customerTags'));
        tagSnap.forEach(d => {
          if (customers[d.id]) customers[d.id].tag = d.data().tag || null;
        });
      } catch (e) { /* non-critical */ }
      const list_ = Object.values(customers);
      list.innerHTML = list_.length ? '' : '<p style="color:var(--muted);font-size:13px;">No customers yet.</p>';
      list_.forEach(c => {
        const row = document.createElement('div');
        row.className = 'admin-order-row';
        row.dataset.search = ((c.name || '') + ' ' + c.email).toLowerCase();
        const waNumber = c.whatsapp ? c.whatsapp.replace(/[^0-9]/g, '') : null;
        const tagBadge = c.tag ? `<span class="cust-tag cust-tag-${c.tag}">${c.tag === 'vip' ? '⭐ VIP' : c.tag === 'risk' ? '⚠️ At-Risk' : '🚫 Blacklisted'}</span>` : '';
        row.innerHTML = `
          <div class="info">
            <b>${escapeHtml(c.name || c.email)} ${tagBadge}</b>
            <span>${escapeHtml(c.email)} · ${c.sources.length} record${c.sources.length > 1 ? 's' : ''}</span>
          </div>
          <div class="actions">
            <a class="mini-btn" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(c.email)}" target="_blank" rel="noopener">Email</a>
            ${waNumber ? `<a class="mini-btn" href="https://wa.me/${waNumber}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
            <button type="button" class="mini-btn" data-action="cycle-tag" data-email="${escapeHtml(c.email)}" data-tag="${c.tag || ''}">Tag</button>
          </div>`;
        list.appendChild(row);
      });
      list.querySelectorAll('[data-action="cycle-tag"]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const cycle = { '': 'vip', vip: 'risk', risk: 'blacklist', blacklist: '' };
          const next = cycle[btn.dataset.tag] ?? '';
          try {
            await setDoc(doc(db, 'customerTags', btn.dataset.email), { tag: next || null, email: btn.dataset.email });
            loadAdminCustomers();
          } catch (e) { alert('Could not save tag — check Firestore Rules are published for customerTags.'); }
        });
      });
      compactifyRowActions('adminCustomersList');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--pink);font-size:13px;">Could not load customers.</p>';
    }
  }

  async function getNextOrderNumber() {
    const counterRef = doc(db, 'counters', 'orders');
    const next = await runTransaction(db, async (transaction) => {
      const snap = await transaction.get(counterRef);
      const current = snap.exists() ? (snap.data().next || 1) : 1;
      transaction.set(counterRef, { next: current + 1 }, { merge: true });
      return current;
    });
    return '#' + String(next).padStart(6, '0');
  }

  document.getElementById('adminOrderForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    adminMsg.style.color = 'var(--muted)'; adminMsg.textContent = 'Adding order…';
    try {
      const orderNumber = await getNextOrderNumber();
      const eventDate = document.getElementById('ordEventDate').value;
      await addDoc(ordersCol, {
        orderNumber,
        customerEmail: document.getElementById('ordEmail').value.trim().toLowerCase(),
        title: document.getElementById('ordTitle').value.trim(),
        eventDate,
        days: parseInt(document.getElementById('ordDays').value),
        totalAmount: parseFloat(document.getElementById('ordTotal').value),
        advancePayment: parseFloat(document.getElementById('ordAdvance').value),
        status: 'in-progress',
        paymentStatus: 'unpaid',
        paymentProof: null,
        driveLink: null,
        createdAt: serverTimestamp()
      });
      if (eventDate) {
        try {
          await setDoc(doc(db, 'publicCalendar', eventDate), { booked: true, title: document.getElementById('ordTitle').value.trim() });
          renderYearCalendar();
        } catch (calErr) {
          console.error('Calendar save failed:', calErr);
          adminMsg.style.color = 'var(--gold)';
          adminMsg.textContent = `Order ${orderNumber} added, but the calendar couldn't be updated (permissions?). Check Firestore Rules are published.`;
        }
      }
      e.target.reset();
      if (adminMsg.textContent.indexOf('added, but') === -1) {
        adminMsg.style.color = 'var(--blue)'; adminMsg.textContent = `Order ${orderNumber} added!`;
      }
      loadAdminOrders();
    } catch (err) {
      adminMsg.style.color = 'var(--pink)'; adminMsg.textContent = 'Could not add order.';
    }
  });

  /* ---------------- Referral Leaderboard ---------------- */
  function monthKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }

  /* ---------------- Referral Program scheduling (owner-picked active months) ---------------- */
  let referralActiveMonths = [];
  async function loadReferralSchedule() {
    if (!firebaseReady) return;
    try {
      const snap = await getDoc(doc(db, 'meta', 'referralSchedule'));
      referralActiveMonths = snap.exists() ? (snap.data().activeMonths || []) : [];
    } catch (e) { referralActiveMonths = []; }
    applyReferralVisibility();
  }

  function nextActiveMonthStart(now) {
    for (let i = 1; i <= 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      if (referralActiveMonths.includes(d.getMonth() + 1)) return d;
    }
    return null;
  }

  function applyReferralVisibility() {
    const now = new Date();
    const isActive = referralActiveMonths.includes(now.getMonth() + 1);
    const leaderboardSection = document.getElementById('leaderboard');
    const startingSoonSection = document.getElementById('referralStartingSoon');
    const navLink = document.getElementById('navLeaderboardLink');
    const refBtn = document.getElementById('referralsBtn');

    if (isActive) {
      leaderboardSection.style.display = 'block';
      navLink.style.display = 'inline';
      refBtn.style.display = currentUserIsAdmin ? 'none' : 'block';
      startingSoonSection.style.display = 'none';
      renderCountdown();
      renderLeaderboard();
      renderWinnerBannerFromMeta();
    } else {
      leaderboardSection.style.display = 'none';
      navLink.style.display = 'none';
      refBtn.style.display = 'none';
      const nextStart = nextActiveMonthStart(now);
      const hoursAway = nextStart ? (nextStart - now) / 3600000 : Infinity;
      if (nextStart && hoursAway <= 24) {
        startingSoonSection.style.display = 'block';
        renderStartingSoonCountdown(nextStart);
      } else {
        startingSoonSection.style.display = 'none';
      }
    }
  }

  function renderStartingSoonCountdown(targetDate) {
    const el = document.getElementById('startingSoonBanner');
    function paint() {
      const diff = targetDate - new Date();
      if (diff <= 0) { clearInterval(timer); applyReferralVisibility(); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.innerHTML = `<div class="countdown-banner">🎁 Opens in<div class="cd-nums">${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}</div></div>`;
    }
    paint();
    const timer = setInterval(paint, 1000);
  }

  // Admin: month picker UI
  function renderMonthPicker() {
    const grid = document.getElementById('monthPickerGrid');
    if (!grid) return;
    const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    grid.innerHTML = names.map((n, i) => `
      <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;background:var(--bg-alt);border:1px solid var(--line);border-radius:8px;padding:8px 10px;cursor:pointer;">
        <input type="checkbox" class="month-check" value="${i + 1}" ${referralActiveMonths.includes(i + 1) ? 'checked' : ''}> ${n}
      </label>`).join('');
  }
  document.getElementById('adminTabReferrals')?.addEventListener('click', () => { renderMonthPicker(); });
  document.getElementById('saveMonthScheduleBtn')?.addEventListener('click', async () => {
    const checked = Array.from(document.querySelectorAll('.month-check:checked')).map(c => parseInt(c.value));
    const msg = document.getElementById('monthScheduleMsg');
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      await setDoc(doc(db, 'meta', 'referralSchedule'), { activeMonths: checked, updatedAt: serverTimestamp() });
      referralActiveMonths = checked;
      applyReferralVisibility();
      msg.style.color = 'var(--blue)'; msg.textContent = 'Schedule saved!';
    } catch (e) { msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save.'; }
  });

  /* ---------------- Wallet system ---------------- */
  document.getElementById('walletBtn')?.addEventListener('click', async (e) => {
    e.preventDefault();
    userBadge.classList.remove('open');
    if (!currentUser) return;
    const content = document.getElementById('walletModalContent');
    content.innerHTML = '<p style="color:var(--muted);font-size:14px;">Loading…</p>';
    document.getElementById('walletModal').style.display = 'flex';
    try {
      const uSnap = await getDoc(doc(db, 'users', currentUser.uid));
      const d = uSnap.exists() ? uSnap.data() : {};
      if (d.hasReferralDiscount) {
        content.innerHTML = `
          <div class="ref-stat-row" style="grid-template-columns:1fr;">
            <div><div class="val">${d.walletPercent || 0}%</div><div class="lbl">Discount Available</div></div>
          </div>
          <p style="color:var(--gold-text);font-size:13.5px;margin-top:10px;">${escapeHtml(d.walletNote || "You've got a discount waiting! Add a package to your cart to use it.")}</p>`;
      } else {
        content.innerHTML = `<p style="color:var(--muted);font-size:14px;">Your wallet is empty right now. Keep referring friends for a chance to win!</p>`;
      }
    } catch (e) {
      content.innerHTML = '<p style="color:var(--pink);font-size:14px;">Could not load your wallet.</p>';
    }
  });
  document.getElementById('walletModalClose')?.addEventListener('click', () => { document.getElementById('walletModal').style.display = 'none'; });
  document.getElementById('walletModal')?.addEventListener('click', (e) => { if (e.target.id === 'walletModal') e.target.style.display = 'none'; });

  document.getElementById('walletSearchBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('walletSearchEmail').value.trim().toLowerCase();
    if (!email) return;
    try {
      const q = query(usersCol, where('email', '==', email));
      const snap = await getDocs(q);
      if (snap.empty) { alert('No account found with that email.'); return; }
      const uDoc = snap.docs[0];
      const d = uDoc.data();
      document.getElementById('walletEditBox').style.display = 'block';
      document.getElementById('walletEditBox').dataset.uid = uDoc.id;
      document.getElementById('walletCustomerName').textContent = d.name || email;
      document.getElementById('walletHasDiscount').checked = !!d.hasReferralDiscount;
      document.getElementById('walletPercent').value = d.walletPercent || '';
      document.getElementById('walletNote').value = d.walletNote || '';
    } catch (e) { alert('Could not find that customer.'); }
  });
  document.getElementById('walletSaveBtn')?.addEventListener('click', async () => {
    const uid = document.getElementById('walletEditBox').dataset.uid;
    if (!uid) return;
    const msg = document.getElementById('walletSaveMsg');
    msg.style.color = 'var(--muted)'; msg.textContent = 'Saving…';
    try {
      await updateDoc(doc(db, 'users', uid), {
        hasReferralDiscount: document.getElementById('walletHasDiscount').checked,
        walletPercent: parseFloat(document.getElementById('walletPercent').value) || 0,
        walletNote: document.getElementById('walletNote').value.trim()
      });
      logAdminActivity('Updated customer wallet', uid);
      msg.style.color = 'var(--blue)'; msg.textContent = 'Wallet saved!';
    } catch (e) { msg.style.color = 'var(--pink)'; msg.textContent = 'Could not save.'; }
  });

  function renderCountdown() {
    const el = document.getElementById('countdownBanner');
    if (!el) return;
    const now = new Date();
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1); // midnight, 1st of next month
    const msLeft = monthEnd - now;
    const hoursLeft = msLeft / (1000 * 60 * 60);
    if (hoursLeft > 24 || hoursLeft < 0) { el.innerHTML = ''; return; }
    function paint() {
      const diff = monthEnd - new Date();
      if (diff <= 0) { el.innerHTML = ''; clearInterval(timer); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      el.innerHTML = `<div class="countdown-banner">🏆 Leaderboard closes in<div class="cd-nums">${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}</div></div>`;
    }
    paint();
    const timer = setInterval(paint, 1000);
  }

  async function renderLeaderboard() {
    const list = document.getElementById('leaderboardList');
    if (!list || !firebaseReady) return;
    try {
      const now = new Date();
      const startOfMonth = Timestamp.fromDate(new Date(now.getFullYear(), now.getMonth(), 1));
      const q = query(usersCol, where('referredAt', '>=', startOfMonth));
      const snap = await getDocs(q);
      const counts = {};
      snap.forEach(d => {
        const rb = d.data().referredBy;
        if (rb) counts[rb] = (counts[rb] || 0) + 1;
      });
      const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (!ranked.length) {
        list.innerHTML = '<p style="color:var(--muted);font-size:14px;">No referrals yet this month — be the first!</p>';
        return;
      }
      const rows = await Promise.all(ranked.map(async ([uid, count], i) => {
        let name = 'Someone';
        try { const uSnap = await getDoc(doc(db, 'users', uid)); if (uSnap.exists()) name = uSnap.data().name || name; } catch (e) {}
        return `<div class="leaderboard-row"><span class="leaderboard-rank">${i + 1}</span><span class="leaderboard-name">${escapeHtml(name)}</span><span class="leaderboard-count">${count} referral${count > 1 ? 's' : ''}</span></div>`;
      }));
      list.innerHTML = rows.join('');
    } catch (err) {
      list.innerHTML = '<p style="color:var(--muted);font-size:14px;">Leaderboard unavailable right now.</p>';
    }
  }

  async function renderWinnerBannerFromMeta() {
    if (!firebaseReady) return;
    try {
      const metaSnap = await getDoc(doc(db, 'meta', 'referralLeaderboard'));
      if (metaSnap.exists()) renderWinnerBanner(metaSnap.data().winnerName || null);
    } catch (e) { /* non-critical */ }
  }

  async function checkMonthlyReferralReset() {
    if (!firebaseReady || !currentUserIsOwner) return;
    try {
      const metaRef = doc(db, 'meta', 'referralLeaderboard');
      const now = new Date();
      const currentKey = monthKey(now);
      const metaSnap = await getDoc(metaRef);
      if (!metaSnap.exists()) {
        await setDoc(metaRef, { lastResetMonth: currentKey });
        return;
      }
      const data = metaSnap.data();
      if (data.lastResetMonth === currentKey) {
        renderWinnerBanner(data.winnerName || null);
        return;
      }
      // A new month has started — compute winner from the month that just ended
      const [py, pm] = data.lastResetMonth.split('-').map(Number);
      const prevStart = Timestamp.fromDate(new Date(py, pm - 1, 1));
      const prevEnd = Timestamp.fromDate(new Date(py, pm, 1));
      const q = query(usersCol, where('referredAt', '>=', prevStart), where('referredAt', '<', prevEnd));
      const snap = await getDocs(q);
      const counts = {};
      snap.forEach(d => { const rb = d.data().referredBy; if (rb) counts[rb] = (counts[rb] || 0) + 1; });
      const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      let winnerName = null, winnerUid = null;
      if (ranked.length) {
        winnerUid = ranked[0][0];
        const wSnap = await getDoc(doc(db, 'users', winnerUid));
        winnerName = wSnap.exists() ? (wSnap.data().name || 'Someone') : 'Someone';
        await updateDoc(doc(db, 'users', winnerUid), {
          hasReferralDiscount: true,
          walletPercent: 0,
          walletNote: "🏆 You won this month's referral leaderboard! Add a package to your cart to see your surprise discount at checkout."
        });
      }
      await setDoc(metaRef, { lastResetMonth: currentKey, winnerName, winnerUid, resetAt: serverTimestamp() });
      renderWinnerBanner(winnerName);
    } catch (e) { /* non-critical */ }
  }

  function renderWinnerBanner(winnerName) {
    const el = document.getElementById('winnerBanner');
    if (!el) return;
    if (!winnerName) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="winner-banner">🎉 Last month's referral champion: <b>${escapeHtml(winnerName)}</b> — they've unlocked a surprise discount!</div>`;
  }

  if (firebaseReady) loadReferralSchedule();

  /* ---------------- Public Booking Calendar ---------------- */
  async function renderYearCalendar() {
    const grid = document.getElementById('calendarYearGrid');
    if (!grid) return;
    if (!firebaseReady) {
      grid.innerHTML = `<p style="color:var(--pink);font-size:14px;">Calendar unavailable — Firebase isn't configured on this page.</p>`;
      return;
    }
    let bookedDates = new Map();
    try {
      // Race against a timeout so a stuck/hanging Firestore connection can never leave this
      // stuck on "Loading calendar…" forever — after 8s we just show the calendar without booked dates.
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('calendar-timeout')), 8000));
      const snap = await Promise.race([getDocs(collection(db, 'publicCalendar')), timeout]);
      snap.forEach(d => bookedDates.set(d.id, d.data().title || ''));
    } catch (e) {
      console.error('Calendar data fetch failed or timed out:', e);
      /* fall through — still render the calendar grid below, just without booked-date highlighting */
    }

    const year = new Date().getFullYear();
    const todayStr = new Date().toISOString().slice(0, 10);
    const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    let html = '';
    for (let m = 0; m < 12; m++) {
      const firstDay = new Date(year, m, 1);
      const daysInMonth = new Date(year, m + 1, 0).getDate();
      const startWeekday = firstDay.getDay();
      let cells = '<span class="dow">S</span><span class="dow">M</span><span class="dow">T</span><span class="dow">W</span><span class="dow">T</span><span class="dow">F</span><span class="dow">S</span>';
      for (let i = 0; i < startWeekday; i++) cells += '<span class="day"></span>';
      for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${year}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const classes = ['day'];
        if (bookedDates.has(dateStr)) classes.push('booked');
        if (dateStr === todayStr) classes.push('today');
        cells += `<span class="${classes.join(' ')}" data-date="${dateStr}" title="${escapeHtml(bookedDates.get(dateStr) || '')}">${d}</span>`;
      }
      html += `<div class="mini-month"><h4>${monthNames[m]} ${year}</h4><div class="mini-month-grid">${cells}</div></div>`;
    }
    grid.innerHTML = html;
    bindCalendarAdminClicks();
  }
  renderYearCalendar();

  function bindCalendarAdminClicks() {
    const grid = document.getElementById('calendarYearGrid');
    if (!grid) return;
    grid.classList.toggle('admin-editable', !!currentUserIsAdmin);
    const hint = document.getElementById('calendarAdminHint');
    if (hint) hint.style.display = currentUserIsAdmin ? 'block' : 'none';
    if (!currentUserIsAdmin) return;
    grid.querySelectorAll('.day[data-date]').forEach(el => {
      el.onclick = async () => {
        const dateStr = el.dataset.date;
        const isBooked = el.classList.contains('booked');
        if (isBooked) {
          if (!confirm(`Remove booking on ${dateStr}?\n\n(This only clears the calendar mark — it does not delete any linked order.)`)) return;
          try {
            await deleteDoc(doc(db, 'publicCalendar', dateStr));
            logAdminActivity('Removed calendar booking', dateStr);
            renderYearCalendar();
          } catch (e) { alert('Could not update calendar.'); }
        } else {
          const titleVal = prompt(`Mark ${dateStr} as booked. Enter a short note/title:`);
          if (titleVal === null) return;
          try {
            await setDoc(doc(db, 'publicCalendar', dateStr), { booked: true, title: titleVal.trim() || 'Booked' });
            logAdminActivity('Added calendar booking', dateStr);
            renderYearCalendar();
          } catch (e) { alert('Could not update calendar.'); }
        }
      };
    });
  }

  async function checkAdminWarningBanner() {
    const banner = document.getElementById('adminWarningBanner');
    if (!banner || !firebaseReady) return;
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);
      const q = query(ordersCol, where('eventDate', '==', tomorrowStr));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const titles = snap.docs.map(d => d.data().title || 'Untitled').join(', ');
        banner.textContent = `⚠️ Work scheduled tomorrow: ${titles}`;
        banner.style.display = 'block';
        document.querySelector('header').style.marginTop = banner.offsetHeight + 'px';
      } else {
        banner.style.display = 'none';
        document.querySelector('header').style.marginTop = '0';
      }
    } catch (e) { /* non-critical */ }
  }

  // Star picker
  let selectedRating = 0;
  const starEls = document.querySelectorAll('#starPicker span');
  starEls.forEach(s => {
    s.addEventListener('click', () => {
      selectedRating = parseInt(s.dataset.v);
      starEls.forEach(st => st.classList.toggle('active', parseInt(st.dataset.v) <= selectedRating));
    });
  });

  // Image compression + preview
  let compressedImage = null;
  document.getElementById('revImage').addEventListener('change', (e) => {
    const file = e.target.files[0];
    compressedImage = null;
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 800;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        compressedImage = canvas.toDataURL('image/jpeg', 0.7);
        const preview = document.getElementById('imgPreview');
        preview.src = compressedImage;
        preview.style.display = 'block';
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  function compactifyRowActions(containerId) {
    document.querySelectorAll(`#${containerId} .admin-order-row .actions`).forEach(actionsDiv => {
      const buttons = Array.from(actionsDiv.children);
      if (buttons.length <= 1) return;
      actionsDiv.classList.add('row-menu-wrap');
      actionsDiv.innerHTML = '';
      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'row-menu-btn';
      menuBtn.setAttribute('aria-label', 'More options');
      menuBtn.textContent = '⋮';
      const dropdown = document.createElement('div');
      dropdown.className = 'row-menu-dropdown';
      buttons.forEach(b => dropdown.appendChild(b));
      actionsDiv.appendChild(menuBtn);
      actionsDiv.appendChild(dropdown);
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = dropdown.classList.contains('open');
        document.querySelectorAll('.row-menu-dropdown.open').forEach(d => d.classList.remove('open'));
        if (!wasOpen) dropdown.classList.add('open');
      });
    });
  }
  document.addEventListener('click', () => document.querySelectorAll('.row-menu-dropdown.open').forEach(d => d.classList.remove('open')));

  function updateOwnerOnlyVisibility() {
    document.querySelectorAll('.owner-only-el').forEach(el => {
      el.style.display = currentUserIsOwner ? '' : 'none';
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // Reusable skeleton placeholder grid — shown while a section's data is loading.
  function skeletonGridHtml(count) {
    return `<div class="skeleton-grid">${Array.from({ length: count }).map(() => `
      <div class="skeleton-card">
        <div class="skeleton-shape skel-img"></div>
        <div class="skeleton-body">
          <div class="skeleton-shape skel-line"></div>
          <div class="skeleton-shape skel-line short"></div>
        </div>
      </div>`).join('')}</div>`;
  }

  // Reusable empty-state block — icon + message, used instead of a bare line of muted text.
  function emptyStateHtml(icon, message) {
    return `<div class="empty-state"><div class="empty-state-icon">${icon}</div><p>${message}</p></div>`;
  }

  // Reusable error-state block — shown when a data fetch genuinely fails (not just empty).
  function errorStateHtml(message) {
    return `<div class="empty-state error-state"><div class="empty-state-icon">⚠️</div><p>${message || "Something went wrong loading this. Please refresh the page."}</p></div>`;
  }

  function compressImageFile(file, maxW = 800, quality = 0.7) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, maxW / img.width);
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  document.getElementById('reviewForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!firebaseReady) {
      formMsg.style.color = 'var(--pink)';
      formMsg.textContent = 'Reviews are not connected yet. Please contact the site owner.';
      return;
    }
    if (!currentUser) {
      formMsg.style.color = 'var(--pink)';
      formMsg.textContent = 'Please sign in first.';
      return;
    }
    if (selectedRating === 0) {
      formMsg.style.color = 'var(--pink)';
      formMsg.textContent = 'Please select a star rating.';
      return;
    }
    const name = document.getElementById('revName').value.trim();
    const comment = document.getElementById('revComment').value.trim();
    formMsg.style.color = 'var(--muted)';
    formMsg.textContent = 'Submitting…';
    try {
      await addDoc(reviewsCol, {
        uid: currentUser.uid,
        name,
        email: currentUser.email,
        rating: selectedRating,
        comment,
        image: compressedImage || null,
        timestamp: serverTimestamp()
      });
      e.target.reset();
      document.getElementById('imgPreview').style.display = 'none';
      starEls.forEach(st => st.classList.remove('active'));
      selectedRating = 0;
      compressedImage = null;
      formMsg.style.color = 'var(--blue)';
      formMsg.textContent = 'Thank you! Your review is now live.';
    } catch (err) {
      formMsg.style.color = 'var(--pink)';
      formMsg.textContent = 'Something went wrong. Please try again.';
    }
  });

  if (firebaseReady) {
    const q = query(reviewsCol, orderBy('timestamp', 'desc'));
    let reviewsLoadedOnce = false;
    // Safety net: if Firestore never calls back (permission issue, hung connection, etc.),
    // stop showing "Loading reviews…" forever and show a clear error instead.
    setTimeout(() => {
      if (!reviewsLoadedOnce) {
        reviewsList.innerHTML = errorStateHtml("Couldn't load reviews right now — please refresh the page.");
      }
    }, 8000);
    onSnapshot(q, (snap) => {
      reviewsLoadedOnce = true;
      reviewsList.innerHTML = '';
      allReviewDocs = [];
      let total = 0, count = 0;
      if (snap.empty) {
        reviewsList.innerHTML = '<p class="review-empty">No reviews yet — be the first to share your experience!</p>';
      }
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        allReviewDocs.push(d);
        total += d.rating;
        count++;
        const card = document.createElement('div');
        card.className = 'review-card';
        card.innerHTML = `
          <div class="review-top">
            <span class="review-stars">${'★'.repeat(d.rating)}${'☆'.repeat(5 - d.rating)}</span>
            <span class="review-name">${escapeHtml(d.name || 'Anonymous')}</span>
            <button type="button" class="review-delete-btn owner-only-el" data-id="${docSnap.id}" style="display:none;" title="Delete review">🗑️</button>
          </div>
          <p class="review-comment">${escapeHtml(d.comment || '')}</p>
          ${d.image ? `<img class="review-img" src="${d.image}" alt="Screenshot shared by ${escapeHtml(d.name || 'client')}" style="cursor:zoom-in;" data-review-img="${d.image}" loading="lazy">` : ''}
        `;
        reviewsList.appendChild(card);
      });
      document.querySelectorAll('.review-delete-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          if (!confirm('Delete this review permanently?')) return;
          try { await deleteDoc(doc(db, 'reviews', btn.dataset.id)); } catch (e) { alert('Could not delete review.'); }
        });
      });
      document.querySelectorAll('[data-review-img]').forEach(img => {
        img.addEventListener('click', () => openImageLightbox(img.dataset.reviewImg, false));
      });
      updateOwnerOnlyVisibility();
      const avg = count ? (total / count).toFixed(1) : '0.0';
      const fullStars = count ? Math.round(total / count) : 0;
      document.getElementById('avgScore').textContent = count ? avg : '–';
      document.getElementById('summaryStars').textContent = '★'.repeat(fullStars) + '☆'.repeat(5 - fullStars);
      document.getElementById('reviewCount').textContent = count
        ? `Based on ${count} review${count > 1 ? 's' : ''}`
        : 'Be the first to leave a review';

      // Keep structured data's rating in sync with real review data (never fake numbers)
      try {
        const schemaEl = document.getElementById('localBusinessSchema');
        const schema = JSON.parse(schemaEl.textContent);
        if (count > 0) {
          schema.aggregateRating = {
            "@type": "AggregateRating",
            "ratingValue": avg,
            "reviewCount": count
          };
        } else {
          delete schema.aggregateRating;
        }
        schemaEl.textContent = JSON.stringify(schema);
      } catch (e) { /* non-critical */ }
    }, (err) => {
      // This fires on permission-denied or connection errors — without it, a failed
      // listener leaves "Loading reviews…" on screen forever with no explanation.
      console.error('Reviews listener failed:', err);
      reviewsLoadedOnce = true;
      reviewsList.innerHTML = errorStateHtml("Couldn't load reviews right now — please refresh the page.");
    });
  }
