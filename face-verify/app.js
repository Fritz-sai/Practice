/**
 * Face Verify — Upload photo + selfie verification
 * Uses face-api.js for face detection and comparison
 */

const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';
const MATCH_THRESHOLD = 0.6; // euclidean distance below this = same person

const state = {
  modelsLoaded: false,
  referenceImage: null,
  referenceDescriptor: null,
  selfieDescriptor: null,
  stream: null,
};

const elements = {
  loading: document.getElementById('loading'),
  app: document.getElementById('app'),
  uploadZone: document.getElementById('uploadZone'),
  photoInput: document.getElementById('photoInput'),
  photoPreview: document.getElementById('photoPreview'),
  cameraPreview: document.getElementById('cameraPreview'),
  video: document.getElementById('video'),
  selfieCanvas: document.getElementById('selfieCanvas'),
  cameraPlaceholder: document.getElementById('cameraPlaceholder'),
  cameraDenied: document.getElementById('cameraDenied'),
  allowCameraBtn: document.getElementById('allowCameraBtn'),
  cameraDeniedDesc: document.getElementById('cameraDeniedDesc'),
  startCamera: document.getElementById('startCamera'),
  captureBtn: document.getElementById('captureBtn'),
  verifyBtn: document.getElementById('verifyBtn'),
  resultSection: document.getElementById('resultSection'),
  resultIcon: document.getElementById('resultIcon'),
  resultTitle: document.getElementById('resultTitle'),
  resultDesc: document.getElementById('resultDesc'),
  statusBar: document.getElementById('statusBar'),
};

function setStatus(msg) {
  elements.statusBar.textContent = msg;
}

function showResult(type, title, desc) {
  elements.resultSection.className = 'result-section visible ' + type;
  elements.resultIcon.textContent = type === 'match' ? '✓' : type === 'no-match' ? '✗' : '!';
  elements.resultTitle.textContent = title;
  elements.resultDesc.textContent = desc;
}

async function loadModels() {
  try {
    setStatus('Initializing AI backend…');

    await faceapi.tf.setBackend('webgl');
    await faceapi.tf.ready();

    setStatus('Loading face detection models…');

    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);

    state.modelsLoaded = true;
    elements.loading.classList.remove('visible');
    elements.app.style.display = 'block';
    setStatus('Models ready. Upload a photo and take a selfie.');
  } catch (err) {
    console.error('Model loading error:', err);
    elements.loading.innerHTML =
      '<p style="color: var(--danger);">Failed to load models. Check console.</p>';
    setStatus('Error loading models');
  }
}

async function processReferenceImage(file) {
  if (!state.modelsLoaded) return;
  const img = await faceapi.bufferToImage(file);
  state.referenceImage = img;

  const preview = document.createElement('img');
  preview.src = img.src;
  preview.alt = 'Reference';
  elements.photoPreview.innerHTML = '';
  elements.photoPreview.appendChild(preview);

  setStatus('Detecting face in reference photo…');
  const detections = await faceapi
    .detectAllFaces(
      img,
      new faceapi.TinyFaceDetectorOptions({
        inputSize: 224,
        scoreThreshold: 0.5,
      })
    )
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (detections.length === 0) {
    setStatus('No face detected in reference photo.');
    state.referenceDescriptor = null;
    showResult('error', 'No Face Found', 'We couldn\'t detect a face in the uploaded photo. Please use a clear front-facing image.');
    updateVerifyButton();
    return;
  }

  if (detections.length > 1) {
    setStatus('Multiple faces found — using the largest one.');
  }

  state.referenceDescriptor = detections[0].descriptor;
  setStatus('Reference photo ready. Take a selfie.');
  elements.resultSection.classList.remove('visible');
  updateVerifyButton();
}

function showCameraDenied(message) {
  elements.cameraPlaceholder.style.display = 'none';
  elements.video.style.display = 'none';
  elements.selfieCanvas.style.display = 'none';
  if (elements.cameraDeniedDesc && message) {
    elements.cameraDeniedDesc.textContent = message;
  }
  elements.cameraDenied.style.display = 'flex';
}

function hideCameraDenied() {
  elements.cameraDenied.style.display = 'none';
}

function getCameraErrorMessage(err) {
  if (!err || !err.name) return 'Camera access failed. Try using localhost or HTTPS.';
  switch (err.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Camera permission was denied. If you previously blocked it, click the lock/camera icon in the address bar and set Camera to Allow, then refresh the page.';
    case 'NotFoundError':
      return 'No camera found. Please connect a webcam and try again.';
    case 'NotReadableError':
      return 'Camera is in use by another app. Close other apps using the camera and try again.';
    case 'OverconstrainedError':
      return 'Camera does not support the required settings. Try a different browser.';
    case 'SecurityError':
      return 'Camera requires HTTPS. Open this page via https:// or http://localhost/';
    default:
      return 'Camera error: ' + (err.message || err.name);
  }
}

async function requestCameraAccess() {
  if (!window.isSecureContext) {
    const msg = 'Open this page at http://localhost/Practice/face-verify/ — camera does not work on plain HTTP.';
    setStatus('Camera requires secure connection.');
    showResult('error', 'Use HTTPS or localhost', msg);
    showCameraDenied(msg);
    return;
  }

  try {
    hideCameraDenied();
    elements.cameraPlaceholder.style.display = 'flex';
    const placeholderSpan = elements.cameraPlaceholder.querySelector('span');
    if (placeholderSpan) placeholderSpan.textContent = 'Requesting camera…';
    setStatus('Requesting camera access…');

    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: 640, height: 480 },
      audio: false,
    });

    if (placeholderSpan) placeholderSpan.textContent = 'Start camera first';
    elements.video.srcObject = state.stream;
    elements.video.style.display = 'block';
    elements.cameraPlaceholder.style.display = 'none';
    elements.selfieCanvas.style.display = 'none';
    elements.startCamera.textContent = 'Stop Camera';
    elements.captureBtn.disabled = false;
    elements.resultSection.classList.remove('visible');
    setStatus('Camera on. Position your face and click Capture.');

    try {
      if (elements.video.readyState < 2) {
        await new Promise((res) => { elements.video.onloadedmetadata = res; });
      }
      await elements.video.play();
    } catch (e) {}
  } catch (err) {
    console.error('Camera error:', err);
    const placeholderSpan = elements.cameraPlaceholder.querySelector('span');
    if (placeholderSpan) placeholderSpan.textContent = 'Start camera first';
    elements.cameraPlaceholder.style.display = 'none';
    const errMsg = getCameraErrorMessage(err);
    setStatus('Camera not allowed.');
    showResult('error', 'Camera Not Allowed', errMsg);
    showCameraDenied(errMsg);
  }
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus('Camera API not supported in this browser.');
    showResult('error', 'Not Supported', 'Your browser does not support camera access.');
    return;
  }
  await requestCameraAccess();
}

function stopCamera() {
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  elements.video.style.display = 'none';
  elements.video.srcObject = null;
  elements.cameraDenied.style.display = 'none';
  elements.cameraPlaceholder.style.display = 'flex';
  elements.selfieCanvas.style.display = 'none';
  elements.startCamera.textContent = 'Start Camera';
  elements.captureBtn.disabled = true;
  state.selfieDescriptor = null;
  setStatus('Camera stopped.');
  updateVerifyButton();
}

function captureSelfie() {
  if (!state.modelsLoaded || !elements.video.srcObject) return;

  // If already captured → retake
  if (state.selfieDescriptor) {
    state.selfieDescriptor = null;
    elements.selfieCanvas.style.display = 'none';
    elements.video.style.display = 'block';
    elements.captureBtn.textContent = 'Capture Selfie';
    setStatus('Camera on. Position your face and click Capture.');
    updateVerifyButton();
    return;
  }

  const ctx = elements.selfieCanvas.getContext('2d');

  // 🔥 Resize for faster detection
  elements.selfieCanvas.width = 320;
  elements.selfieCanvas.height = 240;

  ctx.drawImage(
    elements.video,
    0,
    0,
    elements.selfieCanvas.width,
    elements.selfieCanvas.height
  );

  elements.selfieCanvas.style.display = 'block';
  elements.video.style.display = 'none';

  setStatus('Analyzing selfie…');

  (async () => {
    try {
      const detections = await faceapi
        .detectAllFaces(
          elements.selfieCanvas,
          new faceapi.TinyFaceDetectorOptions({
            inputSize: 224,
            scoreThreshold: 0.5,
          })
        )
        .withFaceLandmarks()
        .withFaceDescriptors();

      if (detections.length === 0) {
        setStatus('No face in selfie. Try again.');
        elements.selfieCanvas.style.display = 'none';
        elements.video.style.display = 'block';
        return;
      }

      state.selfieDescriptor = detections[0].descriptor;
      elements.captureBtn.textContent = 'Retake Selfie';
      setStatus('Selfie captured. Click Verify Identity.');
      updateVerifyButton();
    } catch (err) {
      console.error('Selfie detection error:', err);
      setStatus('Error analyzing selfie. Check console.');
      elements.selfieCanvas.style.display = 'none';
      elements.video.style.display = 'block';
    }
  })();
}
async function verifyIdentity() {
  if (!state.referenceDescriptor || !state.selfieDescriptor) {
    showResult('error', 'Missing Data', 'Please upload a reference photo and take a selfie first.');
    return;
  }

  setStatus('Comparing faces…');
  elements.verifyBtn.disabled = true;

  const distance = faceapi.euclideanDistance(state.referenceDescriptor, state.selfieDescriptor);
  const similarity = Math.max(0, 1 - distance);
  const match = distance < MATCH_THRESHOLD;

  elements.verifyBtn.disabled = false;

  if (match) {
    showResult('match', 'Identity Verified ✓', `Faces match (similarity: ${(similarity * 100).toFixed(1)}%).`);
    setStatus('Verification successful.');
  } else {
    showResult('no-match', 'Identity Not Verified', `Faces do not match (similarity: ${(similarity * 100).toFixed(1)}%). Please ensure both photos show the same person.`);
    setStatus('Verification failed.');
  }
}

function updateVerifyButton() {
  elements.verifyBtn.disabled = !(state.referenceDescriptor && state.selfieDescriptor);
}

// Upload zone
elements.uploadZone.addEventListener('click', () => elements.photoInput.click());

elements.uploadZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  elements.uploadZone.classList.add('dragover');
});

elements.uploadZone.addEventListener('dragleave', () => {
  elements.uploadZone.classList.remove('dragover');
});

elements.uploadZone.addEventListener('drop', (e) => {
  e.preventDefault();
  elements.uploadZone.classList.remove('dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith('image/')) processReferenceImage(file);
});

elements.photoInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) processReferenceImage(file);
});

// Camera
elements.startCamera.addEventListener('click', () => {
  if (state.stream) {
    stopCamera();
  } else {
    startCamera();
  }
});

elements.allowCameraBtn.addEventListener('click', () => {
  requestCameraAccess();
});

elements.captureBtn.addEventListener('click', captureSelfie);
elements.verifyBtn.addEventListener('click', verifyIdentity);

// Init
loadModels();
