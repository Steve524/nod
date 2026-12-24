import mediapipe as mp, numpy as np, cv2
from mediapipe.tasks.python import vision, BaseOptions
d=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=BaseOptions(model_asset_path='mp/face_landmarker.task'),num_faces=1))
for n in ['front','face-open','face-closed','face-wink','face-think']:
    im=cv2.imread(f'../parts/{n}.png')
    r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(im,cv2.COLOR_BGR2RGB)))
    np.save(f'{n}.npy',np.array([[l.x*im.shape[1],l.y*im.shape[0],l.z*im.shape[1]] for l in r.face_landmarks[0]]))
