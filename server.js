import express from 'express';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

    // ... the rest of your existing route code
const app = express();
app.use(express.json());
app.use(express.static('public')); // Serves  frontend files automaticall

// 1. Initialize Cloudflare R2
const r2Client = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT_URL,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

// 2. Initialize Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// 3. The Integrated Router
app.post('/api/generate-upload-url', async (req, res) => {
    console.log("  THE BACKEND IS RUNNING MY NEW CODE!!! ");

    // ... the rest of your existing route code
  try {
    const { userId, challengeId, fileType } = req.body;
    
    if (!userId || !challengeId || !fileType) {
      return res.status(400).json({ error: 'Missing parameters: userId, challengeId, or fileType' });
    }

// Deadline gate: look up the room and reject if its clock has expired
    const { data: challenge, error: challengeError } = await supabase
      .from('challenges')
      .select('deadline, status')
      .eq('id', challengeId)
      .single();

    if (challengeError || !challenge) {
      return res.status(404).json({ success: false, error: 'Challenge not found' });
    }

    if (new Date() > new Date(challenge.deadline)) {
      return res.status(403).json({ success: false, error: 'This challenge has closed. The deadline has passed.' });
    }

    const fileName = `challenge_${challengeId}/user_${userId}_${Date.now()}.${fileType}`;

    // A. Generate Cloudflare presigned URL
    const command = new PutObjectCommand({
      Bucket: 'video-challenge-subs', 
      Key: fileName,
      ContentType: `video/${fileType}`,
    });
    const presignedUrl = await getSignedUrl(r2Client, command, { expiresIn: 300 });

    // B. Write tracking entry directly to Supabase
    const { data, error } = await supabase
      .from('submissions')
      .insert([
        { 
          user_id: userId, 
          challenge_id: challengeId, 
          video_url: fileName,
          vote_count: 0
        }
      ]);

    if (error) {
      console.error("Supabase Database Insertion Error:", error.message);
      return res.status(400).json({ success: false, error: `Database rejected entry: ${error.message}` });
    }

    // C. Success response
    res.json({
      success: true,
      uploadUrl: presignedUrl,
      fileKey: fileName
    });

  } catch (error) {
    console.error("System Failure:", error);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

// --- VOTING ENDPOINT ---
app.post('/api/vote', async (req, res) => {
  const { submissionId } = req.body;

  // Validation check: Make sure they actually sent an ID
  if (!submissionId) {
    return res.status(400).json({ success: false, error: 'submissionId is required' });
  }

  try {
    // 1. Grab the current submission row to read its current vote count
    const { data: currentData, error: readError } = await supabase
      .from('submissions')
      .select('vote_count')
      .eq('id', submissionId)
      .single();

    if (readError) throw readError;

    const currentVotes = currentData.vote_count || 0;

    // 2. Increment the value locally and write it back
    const { data, error: updateError } = await supabase
      .from('submissions')
      .update({ vote_count: currentVotes + 1 })
      .eq('id', submissionId);

    if (updateError) throw updateError;

    return res.json({ success: true, message: `Vote recorded successfully for submission ${submissionId}!` });
  } catch (err) {
     // Private server console
    console.error('Voting System Error:', err.message);
     // Sends clean message
    return res.status(500).json({ success: false, error: 'Database error encountered while saving vote.' });
 }
}); // Closing Wrapper

// --- CREATE A CHALLENGE (ROOM) ---
app.post('/api/challenges', async (req, res) => {
  try {
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ success: false, error: 'title is required' });
    }

    // Global clock: this room's deadline is 2 hours from right now
    const deadline = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('challenges')
      .insert([{ title, status: 'active', deadline }])
      .select()
      .single();

    if (error) {
      console.error('Challenge creation error:', error.message);
      return res.status(400).json({ success: false, error: error.message });
    }

    res.json({ success: true, challenge: data });
  } catch (err) {
    console.error('System Failure:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});


// --- LIST ALL CHALLENGES (ROOMS) ---
app.get('/api/challenges', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('challenges')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Challenge list error:', error.message);
      return res.status(400).json({ success: false, error: error.message });
    }

    res.json({ success: true, challenges: data });
  } catch (err) {
    console.error('System Failure:', err);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(` Fully integrated backend live on port ${PORT}`));
