const admin = require("firebase-admin");

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    // 1. 요청한 사람이 로그인한 '관리자(admin)'인지 토큰으로 검증
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!idToken) return res.status(401).json({ error: "인증 토큰이 없습니다." });

    const decoded = await admin.auth().verifyIdToken(idToken);
    const callerDoc = await admin.firestore().collection("users").doc(decoded.uid).get();
    if (!callerDoc.exists || callerDoc.data().role !== "admin") {
      return res.status(403).json({ error: "관리자만 삭제할 수 있습니다." });
    }

    // 2. 삭제할 대상 UID 확인
    const { targetUid } = req.body;
    if (!targetUid) return res.status(400).json({ error: "삭제할 대상이 없습니다." });
    if (targetUid === decoded.uid) {
      return res.status(400).json({ error: "본인 계정은 삭제할 수 없습니다." });
    }

    // 3. Firestore(권한 문서) + Authentication(로그인 계정) 동시 완전 삭제
    await admin.firestore().collection("users").doc(targetUid).delete();
    await admin.auth().deleteUser(targetUid);

    return res.status(200).json({ ok: true });
  } catch (err) {
    // Authentication에 이미 없는 계정인 경우에도 에러 없이 통과
    if (err.code === "auth/user-not-found") {
      return res.status(200).json({ ok: true });
    }
    return res.status(500).json({ error: err.message });
  }
};
