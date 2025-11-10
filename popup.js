document.getElementById("generate").addEventListener("click", () => {
  console.log("[Popup] Bouton cliqué → demande de récupération des slots");
  setStatus("Connexion Google…");

  chrome.runtime.sendMessage({ action: "fetchSlots" }, response => {
    console.log("[Popup] Réponse reçue :", response);

    // Pas de réponse du tout → problème runtime/OAuth
    if (!response) {
      console.error("[Popup] Aucune réponse ← Peut-être un problème de token ou fetchSlots");
      setStatus("Échec de la connexion Google");
      return;
    }

    // Réponse reçue mais avec erreur
    if (!response.ok) {
      console.error("[Popup] Erreur système :", response.error);
      setStatus("Erreur: " + (response.error || "Inconnue"));
      return;
    }

    // Réponse OK → slots trouvés
    const result = response.slots.join("\n\n");
    document.getElementById("result").innerText =
      result || "Aucune dispo trouvée pour des créneaux de 30min";

    console.log("[Popup] Slots affichés avec succès ✅");
    setStatus("✔ Terminé");
  });
});

function setStatus(t) {
  console.log("[Popup STATUS]", t);
  document.getElementById("status").innerText = t;
}


function setStatus(t){
  document.getElementById("status").innerText = t;
}

document.getElementById("logout").addEventListener("click", () => {
  chrome.identity.getAuthToken({ interactive: false }, token => {
    if (!token) return;

    chrome.identity.removeCachedAuthToken({ token }, () => {
      console.log("Token supprimé, vous pouvez vous reconnecter");
      alert("Déconnecté ! Vous pouvez maintenant vous reconnecter avec un autre compte.");
      document.getElementById("status").innerText = "Déconnecté";
    });
  });
});
