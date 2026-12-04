from rest_framework.response import Response
from rest_framework.views import APIView


class Me(APIView):
    def get(self, request):
        user = request.user
        return Response(
            {
                "id": str(user.pk),
                "email": user.email,
                "name": user.name,
                "imageUrl": user.image_url,
                "clerkId": user.clerk_id,
            }
        )
