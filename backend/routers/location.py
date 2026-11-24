import httpx
from fastapi import APIRouter, Query
from fastapi import Depends

from backend.models import User
from backend.security import current_user

router = APIRouter(prefix="/api/location", tags=["location"])
OVERPASS = "https://overpass-api.de/api/interpreter"


@router.get("/nearest-police")
async def nearest_police(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180),
                         _user: User = Depends(current_user)):
    query = f"[out:json];node(around:10000,{lat},{lon})[amenity=police];out body;"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(OVERPASS, params={"data": query})
            response.raise_for_status()
        elements = response.json().get("elements", [])
        elements.sort(key=lambda p: (p.get("lat", lat)-lat)**2 + (p.get("lon", lon)-lon)**2)
        return {"stations": [{"name": e.get("tags", {}).get("name", "Police station"),
                              "latitude": e.get("lat"), "longitude": e.get("lon")}
                             for e in elements[:3]], "message": ""}
    except (httpx.HTTPError, ValueError):
        return {"stations": [], "message": "Police station lookup is unavailable right now."}
