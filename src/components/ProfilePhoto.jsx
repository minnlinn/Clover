import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { resizePhoto } from '../data/photo';

export default function ProfilePhoto({ photoUrl, onUpload, onRemove }) {
  const [photo, setPhoto] = useState(photoUrl || null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      const dataUrl = await resizePhoto(file, 384);
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      await onUpload(blob);
      setPhoto(dataUrl);
      setMessage('Profile photo saved securely.');
    } catch (error) {
      setMessage(error.message || 'Could not save this photo. Try a smaller JPEG or PNG.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await onRemove();
      setPhoto(null);
      setMessage('Profile photo removed.');
    } catch (error) {
      setMessage(error.message || 'Could not remove the profile photo.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="profile-photo">
    <div className="profile-photo-preview">{photo ? <img src={photo} alt="Your profile photo" /> : <UserRound aria-hidden="true" />}</div>
    <div><label>Profile photo<input type="file" accept="image/*" onChange={upload} disabled={busy} /></label>{photo && <button className="text-btn" type="button" disabled={busy} onClick={remove}>Remove photo</button>}<p role="status">{busy ? 'Saving photo…' : message}</p></div>
  </div>;
}
