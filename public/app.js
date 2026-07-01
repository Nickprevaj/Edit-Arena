/**
 *  VIDEO RANKED ENGINE - FRONTEND ORCHESTRATION SCRIPT
 * Coordinates between the user's browser,  Node.js backend, and Cloudflare R2 storage.
 */

// 1. The Core 3-Step Pipeline Function
async function handleVideoSubmission(file, videoTitle, authorName) {
  try {
    console.log('📡 [1/3] Contacting backend for secure Cloudflare R2 ticket...');
    
    // Request a short-lived presigned upload link from your local server
    const tokenResponse = await fetch('/api/generate-upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId:  'fcceaa78-a9ca-4b16-b9ce-20c3abddfe54',
        challengeId: 1,
        fileName: file.name,
        fileType: file.type // Pass content-type (e.g., 'video/mp4')
      })
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.json();
      throw new Error(`Backend rejected signing request: ${errorData.error}`);
    }

    const { uploadUrl, fileKey } = await tokenResponse.json();
    console.log(' Ticket received. Temporary secure pathway authorized.');

    console.log(' [2/3] Streaming video binary directly to Cloudflare global network...');

    // Push the raw binary file directly to Cloudflare via PUT request
    const r2Response = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': file.type },
      body: file // The raw video file blob object
    });

    if (!r2Response.ok) {
      throw new Error('Cloudflare R2 cloud bucket rejected the stream payload.');
    }
    console.log(' Upload complete! Asset securely sitting inside Cloudflare R2.');

    console.log(' [3/3] Informing Supabase database to index the new metadata ledger...');

console.log(" Frontend payload check:", { currentUserId, activeId, fileType: file.type });
    // Tell your Node backend to log a permanent row inside your 'submissions' table
    const ledgerResponse = await fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 1,
        challengeId: activeId,
        fileKey: file.type // Pass the unique key used to name the file in R2
      })
    });

    if (!ledgerResponse.ok) {
      const errorData = await ledgerResponse.json();
      throw new Error(`Database registration failed: ${errorData.error}`);
    }

    const finalResult = await ledgerResponse.json();
    console.log(' SYSTEM SUCCESS! Submission fully registered in Supabase.');
    
    alert(`Success! "${videoTitle}" is now live on the ranked leaderboard.`);
    return finalResult.submission;

  } catch (error) {
    console.error(' PLATFORM PIPELINE FAILURE:', error.message);
    alert(`Upload Aborted: ${error.message}`);
  }
}

// 2. DOM Event Listener (Triggers when user clicks the submit button)
document.getElementById('uploadForm').addEventListener('submit', async (event) => {
  event.preventDefault(); // Halt default HTML form submission/page reload

  // Extract raw user inputs from form elements
  const videoFileElement = document.getElementById('videoFile');
  const titleInput = document.getElementById('videoTitle').value.trim();
  const nameInput = document.getElementById('creatorName').value.trim();

  const file = videoFileElement.files[0];

  // UI Safety Check
  if (!file) {
    alert('Error: Please choose a valid video file first.');
    return;
  }

  // Fire off the backend -> cloud pipeline execution block
  await handleVideoSubmission(file, titleInput, nameInput);
  
  // Clear the form fields upon completion
  document.getElementById('uploadForm').reset();
});
