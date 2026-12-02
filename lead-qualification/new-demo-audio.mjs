import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const call = JSON.parse(await readFile(new URL('./demo-call.json', import.meta.url), 'utf8'));
const sampleRate = 16000;
const synthesize = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$dialogue = [Console]::ReadLine() | ConvertFrom-Json
$speech = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000, 'Sixteen', 'Mono')
try {
    $voice = $speech.GetInstalledVoices() | Where-Object {
        $_.Enabled -and $_.VoiceInfo.Culture.TwoLetterISOLanguageName -eq 'en'
    } | Select-Object -First 1
    if (-not $voice) { throw 'An English Windows speech voice is required.' }
    $speech.SelectVoice($voice.VoiceInfo.Name)
    foreach ($line in $dialogue) {
        $stream = [System.IO.MemoryStream]::new()
        try {
            $speech.Rate = [int]$line.channel * -2
            $speech.SetOutputToAudioStream($stream, $format)
            $speech.Speak([string]$line.transcript)
            $speech.SetOutputToNull()
            [Convert]::ToBase64String($stream.ToArray())
        } finally { $stream.Dispose() }
    }
} finally { $speech.Dispose() }
`;

try {
  const monoTracks = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', synthesize], {
    input: JSON.stringify(call.utterances) + '\n',
    encoding: 'utf8',
    timeout: 45000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  }).trim().split(/\r?\n/).map(line => Buffer.from(line, 'base64'));
  if (monoTracks.length !== call.utterances.length ||
      monoTracks.some(track => !track.length || track.length % 2)) {
    throw new Error('Windows returned incomplete or invalid speech audio.');
  }

  const halfSecondOfSilence = Buffer.alloc(sampleRate * 2);
  const tracks = monoTracks.flatMap((mono, index) => {
    const channel = call.utterances[index].channel;
    const stereo = Buffer.alloc(mono.length * 2);
    for (let offset = 0; offset < mono.length; offset += 2) {
      stereo.writeInt16LE(mono.readInt16LE(offset), offset * 2 + channel * 2);
    }
    return [stereo, halfSecondOfSilence];
  });
  const pcm = Buffer.concat(tracks);

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 4, 28);
  header.writeUInt16LE(4, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  const output = process.argv[2] ?? new URL('./demo-call.wav', import.meta.url);
  await writeFile(output, Buffer.concat([header, pcm]), { flag: 'wx' });
  console.log('Created ' + (output.pathname ?? output));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
