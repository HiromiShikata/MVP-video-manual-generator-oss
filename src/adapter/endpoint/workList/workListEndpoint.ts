import type {
	RecordingRepository,
	UserDirectory,
} from "../../../domain/usecase/ports";
import type { User } from "../../../domain/user/User";
import { WorkListGetUseCase } from "../../../usecase/workList/WorkListGetUseCase";
import type { WorkListRepository } from "../../../usecase/workList/workListPorts";

export type WorkListEndpointDependencies = {
	workListRepository: WorkListRepository;
	recordingRepository: RecordingRepository;
	userDirectory: UserDirectory;
	viewerResolver: (request: Request) => Promise<User | null>;
};

export const handleWorkListRequest = async (
	request: Request,
	dependencies: WorkListEndpointDependencies,
): Promise<Response | null> => {
	if (
		new URL(request.url).pathname !== "/api/works" ||
		request.method !== "GET"
	)
		return null;
	const viewer = await dependencies.viewerResolver(request);
	if (viewer === null)
		return Response.json({ error: "unauthenticated" }, { status: 401 });
	const result = await WorkListGetUseCase({
		workListRepository: dependencies.workListRepository,
		recordingRepository: dependencies.recordingRepository,
		userDirectory: dependencies.userDirectory,
	})(viewer);
	if (result.status === "forbidden")
		return Response.json({ error: "viewerNotActive" }, { status: 403 });
	return Response.json(result);
};
