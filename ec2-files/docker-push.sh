export REGISTRY="cryptoshinigami"
export TAG="$(date +%Y-%m-%d)-v1.0"

docker tag ctf-broken_vault:latest $REGISTRY/broken_vault:$TAG
docker tag ctf-wrong_student:latest $REGISTRY/wrong_student:$TAG
docker tag ctf-forgotten_door:latest $REGISTRY/forgotten_door:$TAG
docker tag ctf-cookie_man:latest $REGISTRY/cookie_man:$TAG
docker tag ctf-ai_prompt_injection_1:latest $REGISTRY/ai_prompt_injection:$TAG

docker push $REGISTRY/broken_vault:$TAG
docker push $REGISTRY/wrong_student:$TAG
docker push $REGISTRY/forgotten_door:$TAG
docker push $REGISTRY/cookie_man:$TAG
docker push $REGISTRY/ai_prompt_injection:$TAG
